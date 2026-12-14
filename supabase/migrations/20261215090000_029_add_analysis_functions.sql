-- ========================================
-- 分析画面用の集計関数（フェーズ1・2：個人の実績と比較）
-- ========================================
--
-- 【集計のルール】（2026-12-14 合意。ANALYTICS_PLAN.md 2-2 参照）
-- ・対象案件 … 実納品日（actual_delivery_date）が入っている案件。
--               期間は実納品日で区切る。
-- ・担当案件 … メイン編集者の案件を主指標にする。
--               サブ編集者として関わった案件は件数・作業時間を別の欄に出す。
-- ・目標達成 … 目標時間（target_hours）が入っている案件で、
--               案件全体の実働（actual_hours。サブ編集者の時間も含む）が目標以内。
--               目標時間が無い案件は達成率の分母から外す。
-- ・公開範囲 … ログインしている人は全員、全員の名前と数字を見られる。
--               ただし上長評価の点数は、これまでどおりリーダー・役員・管理者だけに返す
--               （承認画面で「点数はリーダーと役員だけが見られる」と案内しているため）。
--
-- 【なぜ SECURITY DEFINER か】
-- RLS により、スタッフは自分が関わる案件しか読めない。
-- 全員の数字を比べるには RLS を越えて集計する必要があるため、
-- 呼び出し元がログイン済みの有効ユーザーであることを関数内で確認したうえで
-- 集計値と案件の一覧（金額・コメント等は含まない）だけを返す。
-- anon からは実行できないよう REVOKE する（021 と同じ方式）。
-- ========================================


-- ========================================
-- 1. 人ごとの集計
-- ========================================

CREATE OR REPLACE FUNCTION get_analysis_summary(
  p_from DATE,
  p_to   DATE
)
RETURNS TABLE (
  user_uuid            UUID,
  user_name            TEXT,
  role                 TEXT,
  team_id              UUID,
  team_name            TEXT,
  main_count           INTEGER,  -- メインで担当した納品済み案件数
  main_with_target     INTEGER,  -- そのうち目標時間がある案件数（達成率の分母）
  main_achieved        INTEGER,  -- そのうち目標以内に収めた案件数
  main_target_minutes  BIGINT,   -- 目標時間の合計（目標がある案件のみ）
  main_actual_minutes  BIGINT,   -- 実働の合計（目標がある案件のみ。目標との差の計算用）
  main_total_minutes   BIGINT,   -- 実働の合計（全案件）
  sub_count            INTEGER,  -- サブで関わった納品済み案件数
  sub_minutes          BIGINT,   -- サブ案件で本人が入力した時間
  own_minutes          BIGINT,   -- 対象案件で本人が入力した時間の合計
  score_count          INTEGER,  -- 点数つき評価の件数（リーダー以上のみ）
  score_technical_avg  NUMERIC,  -- 技術面の平均（リーダー以上のみ）
  score_attitude_avg   NUMERIC   -- 対応面の平均（リーダー以上のみ）
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_caller_role     TEXT;
  v_caller_is_admin BOOLEAN;
  v_can_see_scores  BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'ログインが必要です';
  END IF;

  SELECT u.role, COALESCE(u.is_admin, false)
    INTO v_caller_role, v_caller_is_admin
  FROM users u
  WHERE u.auth_user_id = auth.uid()
    AND COALESCE(u.is_active, false) = true;

  IF v_caller_role IS NULL THEN
    RAISE EXCEPTION '有効なユーザーではありません';
  END IF;

  v_can_see_scores := v_caller_role IN ('leader', 'executive') OR v_caller_is_admin;

  RETURN QUERY
  WITH delivered AS (
    SELECT p.id, p.main_editor, p.sub_editors, p.target_hours, p.actual_hours
    FROM projects p
    WHERE p.actual_delivery_date IS NOT NULL
      AND (p_from IS NULL OR p.actual_delivery_date >= p_from)
      AND (p_to   IS NULL OR p.actual_delivery_date <= p_to)
  ),
  main_stats AS (
    SELECT
      d.main_editor AS uid,
      COUNT(*)::INTEGER AS cnt,
      COUNT(*) FILTER (WHERE COALESCE(d.target_hours, 0) > 0)::INTEGER AS with_target,
      COUNT(*) FILTER (WHERE COALESCE(d.target_hours, 0) > 0
                         AND COALESCE(d.actual_hours, 0) <= d.target_hours)::INTEGER AS achieved,
      COALESCE(SUM(d.target_hours) FILTER (WHERE COALESCE(d.target_hours, 0) > 0), 0)::BIGINT AS target_min,
      COALESCE(SUM(COALESCE(d.actual_hours, 0)) FILTER (WHERE COALESCE(d.target_hours, 0) > 0), 0)::BIGINT AS actual_min,
      COALESCE(SUM(COALESCE(d.actual_hours, 0)), 0)::BIGINT AS total_min
    FROM delivered d
    GROUP BY d.main_editor
  ),
  sub_projects AS (
    SELECT DISTINCT d.id, s.uid
    FROM delivered d
    CROSS JOIN LATERAL unnest(COALESCE(d.sub_editors, ARRAY[]::UUID[])) AS s(uid)
    WHERE s.uid IS DISTINCT FROM d.main_editor
  ),
  sub_stats AS (
    SELECT
      sp.uid,
      COUNT(*)::INTEGER AS cnt,
      COALESCE(SUM((SELECT SUM(eh.edit_time) FROM edit_history eh
                     WHERE eh.project_id = sp.id AND eh.editor = sp.uid)), 0)::BIGINT AS minutes
    FROM sub_projects sp
    GROUP BY sp.uid
  ),
  own_stats AS (
    SELECT eh.editor AS uid, COALESCE(SUM(eh.edit_time), 0)::BIGINT AS minutes
    FROM edit_history eh
    JOIN delivered d ON d.id = eh.project_id
    GROUP BY eh.editor
  ),
  score_stats AS (
    SELECT
      le.evaluated_user AS uid,
      COUNT(*) FILTER (WHERE le.score_technical IS NOT NULL OR le.score_attitude IS NOT NULL)::INTEGER AS cnt,
      ROUND(AVG(le.score_technical), 2) AS tech,
      ROUND(AVG(le.score_attitude), 2)  AS att
    FROM leader_evaluation le
    JOIN delivered d ON d.id = le.project_id
    WHERE le.evaluated_user IS NOT NULL
    GROUP BY le.evaluated_user
  )
  SELECT
    u.id,
    u.name,
    u.role,
    u.team_id,
    t.team_name,
    COALESCE(ms.cnt, 0),
    COALESCE(ms.with_target, 0),
    COALESCE(ms.achieved, 0),
    COALESCE(ms.target_min, 0),
    COALESCE(ms.actual_min, 0),
    COALESCE(ms.total_min, 0),
    COALESCE(ss.cnt, 0),
    COALESCE(ss.minutes, 0),
    COALESCE(os.minutes, 0),
    CASE WHEN v_can_see_scores THEN COALESCE(sc.cnt, 0) END,
    CASE WHEN v_can_see_scores THEN sc.tech END,
    CASE WHEN v_can_see_scores THEN sc.att END
  FROM users u
  LEFT JOIN teams t        ON t.id = u.team_id
  LEFT JOIN main_stats ms  ON ms.uid = u.id
  LEFT JOIN sub_stats ss   ON ss.uid = u.id
  LEFT JOIN own_stats os   ON os.uid = u.id
  LEFT JOIN score_stats sc ON sc.uid = u.id
  WHERE COALESCE(u.is_active, false) = true
     OR ms.uid IS NOT NULL OR ss.uid IS NOT NULL OR os.uid IS NOT NULL
  ORDER BY u.name;
END;
$$;

REVOKE ALL ON FUNCTION get_analysis_summary(DATE, DATE) FROM PUBLIC;
REVOKE ALL ON FUNCTION get_analysis_summary(DATE, DATE) FROM anon;
GRANT EXECUTE ON FUNCTION get_analysis_summary(DATE, DATE) TO authenticated;

COMMENT ON FUNCTION get_analysis_summary(DATE, DATE) IS
  '分析画面: 実納品日が期間内の案件について、人ごとの実績を返す。点数はリーダー・役員・管理者のみ。';


-- ========================================
-- 2. ある人の案件一覧（目標との差つき）
-- ========================================

CREATE OR REPLACE FUNCTION get_analysis_projects(
  p_user UUID,
  p_from DATE,
  p_to   DATE
)
RETURNS TABLE (
  project_uuid         UUID,
  project_code         TEXT,
  project_name         TEXT,
  client_name          TEXT,
  actual_delivery_date DATE,
  involvement          TEXT,     -- 'main' / 'sub'
  target_minutes       INTEGER,
  actual_minutes       INTEGER,  -- 案件全体の実働
  own_minutes          BIGINT,   -- この人が入力した時間
  technologies         TEXT[]
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'ログインが必要です';
  END IF;

  IF public.app_current_user_id() IS NULL THEN
    RAISE EXCEPTION '有効なユーザーではありません';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.project_id,
    p.project_name,
    c.client_name,
    p.actual_delivery_date,
    CASE WHEN p.main_editor = p_user THEN 'main' ELSE 'sub' END,
    p.target_hours,
    COALESCE(p.actual_hours, 0),
    COALESCE((SELECT SUM(eh.edit_time) FROM edit_history eh
              WHERE eh.project_id = p.id AND eh.editor = p_user), 0)::BIGINT,
    p.technologies
  FROM projects p
  LEFT JOIN clients c ON c.id = p.client_id
  WHERE p.actual_delivery_date IS NOT NULL
    AND (p_from IS NULL OR p.actual_delivery_date >= p_from)
    AND (p_to   IS NULL OR p.actual_delivery_date <= p_to)
    AND (p.main_editor = p_user OR p_user = ANY(COALESCE(p.sub_editors, ARRAY[]::UUID[])))
  ORDER BY p.actual_delivery_date DESC, p.project_id DESC;
END;
$$;

REVOKE ALL ON FUNCTION get_analysis_projects(UUID, DATE, DATE) FROM PUBLIC;
REVOKE ALL ON FUNCTION get_analysis_projects(UUID, DATE, DATE) FROM anon;
GRANT EXECUTE ON FUNCTION get_analysis_projects(UUID, DATE, DATE) TO authenticated;

COMMENT ON FUNCTION get_analysis_projects(UUID, DATE, DATE) IS
  '分析画面: ある人がメイン／サブで関わった、実納品日が期間内の案件と目標・実働を返す。';


-- ========================================
-- 適用後の確認用クエリ（手動で実行してください）
-- ========================================

-- (1) anon に実行権限が付いていないこと → 0件ならOK
--
-- SELECT routine_name, grantee, privilege_type
-- FROM information_schema.routine_privileges
-- WHERE routine_name IN ('get_analysis_summary', 'get_analysis_projects')
--   AND grantee IN ('anon', 'PUBLIC');

-- (2) 動作確認はアプリ（ブラウザ）の「分析」画面から行うこと。
--     SQL Editor では auth.uid() が NULL のため「ログインが必要です」になるのが正常。
