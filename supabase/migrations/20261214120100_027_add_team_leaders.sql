-- ========================================
-- チームとリーダーを紐づける（1チームに複数リーダー可）
-- ========================================
--
-- 【背景】
-- users.team_id で「誰がどのチームか」は持っているが、
-- 「どのリーダーがどのチームを見ているか」が無かった。
-- そのため、リーダーが自分のチームの案件・承認待ち・メンバーの実績を
-- 絞り込んで見ることができなかった。
--
-- 【方針】
-- 1チームに複数リーダー、1人が複数チームを兼務、の両方に対応するため
-- 中間テーブル team_leaders を作る。
-- （teams に leader_id を1列足す方法は1チーム1リーダーにしか対応できない）
--
-- 評価に直結する名簿なので、変更できるのは管理者（is_admin）だけにする。
-- 閲覧はログイン済みなら誰でも可（チーム名・リーダー名は秘匿情報ではない）。
-- ========================================

CREATE TABLE IF NOT EXISTS team_leaders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (team_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_team_leaders_user_id ON team_leaders(user_id);

COMMENT ON TABLE team_leaders IS
  'チームのリーダー。1チームに複数、1人が複数チームを兼務できる。変更は管理者のみ。';

ALTER TABLE team_leaders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "team_leaders_select_authenticated" ON team_leaders;
DROP POLICY IF EXISTS "team_leaders_admin_insert" ON team_leaders;
DROP POLICY IF EXISTS "team_leaders_admin_delete" ON team_leaders;

CREATE POLICY "team_leaders_select_authenticated"
  ON team_leaders FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "team_leaders_admin_insert"
  ON team_leaders FOR INSERT TO authenticated
  WITH CHECK (public.app_current_user_is_admin());

CREATE POLICY "team_leaders_admin_delete"
  ON team_leaders FOR DELETE TO authenticated
  USING (public.app_current_user_is_admin());

-- UPDATE は使わない（付け外しは INSERT / DELETE で行う）ためポリシーを作らない


-- ========================================
-- 適用後の確認用クエリ（手動で実行してください）
-- ========================================

-- (1) チームごとのリーダー一覧
--
-- SELECT t.team_name, u.name AS リーダー
-- FROM team_leaders tl
-- JOIN teams t ON t.id = tl.team_id
-- JOIN users u ON u.id = tl.user_id
-- ORDER BY t.display_order, t.team_name, u.name;

-- (2) リーダーが1人もいないチーム
--
-- SELECT t.team_id, t.team_name
-- FROM teams t
-- WHERE t.is_active
--   AND NOT EXISTS (SELECT 1 FROM team_leaders tl WHERE tl.team_id = t.id);
