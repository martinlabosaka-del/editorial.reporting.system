// ========================================
// 分析画面（フェーズ1・2：個人の実績と比較）
// ========================================
//
// 集計のルール（ANALYTICS_PLAN.md 2-2 / migration 029 と同じ）
// ・対象案件 … 実納品日が入っている案件。期間は実納品日で区切る。
// ・主指標   … メイン編集者として担当した案件。サブは別の欄。
// ・目標達成 … 目標時間がある案件で、案件全体の実働が目標以内。
// ・全員の名前と数字を全員に見せる（上長評価の点数はリーダー以上のみ。DB側で制御）。

let analysisState = {
  period: 'this_year',
  from: null,
  to: null,
  teamFilter: 'all',     // 'all' / 'mine'（自分が担当するチーム）/ チームUUID
  sortKey: 'name',
  selectedUser: null,    // 詳細を表示する人（UUID）
  summary: [],
  teams: [],
  myTeamIds: []
};

/**
 * 分析画面を表示
 */
async function showAnalysis() {
  hideAllScreens();
  const screen = document.getElementById('analysis-screen');
  screen.classList.remove('hidden');
  saveCurrentScreen('analysis');

  const user = getCurrentUser();
  if (!user) {
    screen.innerHTML = '<div class="card"><div class="message error">ユーザー情報が取得できません</div></div>';
    return;
  }

  if (!analysisState.selectedUser) {
    analysisState.selectedUser = user.id;
  }

  // チームと、自分がリーダーを務めるチーム
  const [teamsResult, leadersResult] = await Promise.all([getTeams(), getTeamLeaders()]);
  analysisState.teams = teamsResult.success ? (teamsResult.data || []) : [];
  analysisState.myTeamIds = leadersResult.success
    ? (leadersResult.data || []).filter(l => l.user_id === user.id).map(l => l.team_id)
    : [];

  // リーダーが初めて開いたときは、自分のチームを初期表示にする
  if (analysisState.teamFilter === 'all' && analysisState.myTeamIds.length > 0 && !analysisState.initialized) {
    analysisState.teamFilter = 'mine';
  }
  analysisState.initialized = true;

  screen.innerHTML = buildAnalysisShell();
  applyAnalysisPeriod(analysisState.period, false);
  await loadAnalysisData();
}

function buildAnalysisShell() {
  const periodOptions = [
    ['this_month', '今月'],
    ['last_month', '先月'],
    ['last_3_months', '直近3か月'],
    ['this_year', '今年'],
    ['last_year', '昨年'],
    ['all', '全期間'],
    ['custom', '期間を指定']
  ].map(([v, label]) => `<option value="${v}" ${analysisState.period === v ? 'selected' : ''}>${label}</option>`).join('');

  const teamOptions = [
    `<option value="all">全員</option>`,
    analysisState.myTeamIds.length > 0 ? `<option value="mine">自分が担当するチーム</option>` : '',
    ...analysisState.teams.map(t => `<option value="${t.id}">${escapeHtml(t.team_name)}</option>`),
    `<option value="none">チーム未所属</option>`
  ].join('');

  return `
    <div class="card">
      <div class="detail-header">
        <h2>分析</h2>
        <div>${createBackButton('showDashboard()')}</div>
      </div>

      <div style="display:flex; flex-wrap:wrap; gap:12px; align-items:flex-end; margin-bottom:8px;">
        <div>
          <label style="display:block; font-size:12px; color:#666;">期間（実納品日）</label>
          <select id="analysis-period" onchange="onAnalysisPeriodChange()" style="padding:8px;">${periodOptions}</select>
        </div>
        <div id="analysis-custom-range" style="display:none; gap:6px; align-items:center;">
          <input type="date" id="analysis-from" style="padding:7px;"> 〜
          <input type="date" id="analysis-to" style="padding:7px;">
          <button class="btn btn-secondary" onclick="onAnalysisCustomApply()">表示</button>
        </div>
        <div>
          <label style="display:block; font-size:12px; color:#666;">一覧の対象</label>
          <select id="analysis-team" onchange="onAnalysisTeamChange()" style="padding:8px;">${teamOptions}</select>
        </div>
        <button class="btn btn-secondary" onclick="loadAnalysisData()">更新</button>
      </div>
      <p style="font-size:12px; color:#777; margin:0;">
        実納品日が入った案件だけを集計します。目標達成は「案件全体の実働（サブ編集者の時間を含む）が目標時間以内」です。
        目標時間がない案件は達成率の計算から外しています。
      </p>
    </div>

    <div id="analysis-person"></div>
    <div id="analysis-members"></div>
    <div id="analysis-projects"></div>
  `;
}

// ----------------------------------------
// 期間
// ----------------------------------------

function toDateString(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function applyAnalysisPeriod(period, reload = true) {
  analysisState.period = period;
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  let from = null;
  let to = null;

  switch (period) {
    case 'this_month':
      from = new Date(y, m, 1); to = new Date(y, m + 1, 0); break;
    case 'last_month':
      from = new Date(y, m - 1, 1); to = new Date(y, m, 0); break;
    case 'last_3_months':
      from = new Date(y, m - 2, 1); to = new Date(y, m + 1, 0); break;
    case 'this_year':
      from = new Date(y, 0, 1); to = new Date(y, 11, 31); break;
    case 'last_year':
      from = new Date(y - 1, 0, 1); to = new Date(y - 1, 11, 31); break;
    case 'all':
      break;
    case 'custom':
      // 入力欄の値を使う
      from = analysisState.from ? new Date(analysisState.from) : null;
      to = analysisState.to ? new Date(analysisState.to) : null;
      break;
  }

  analysisState.from = from ? toDateString(from) : null;
  analysisState.to = to ? toDateString(to) : null;

  const range = document.getElementById('analysis-custom-range');
  if (range) range.style.display = period === 'custom' ? 'flex' : 'none';
  const fromInput = document.getElementById('analysis-from');
  const toInput = document.getElementById('analysis-to');
  if (fromInput) fromInput.value = analysisState.from || '';
  if (toInput) toInput.value = analysisState.to || '';
  const teamSelect = document.getElementById('analysis-team');
  if (teamSelect) teamSelect.value = analysisState.teamFilter;

  if (reload) loadAnalysisData();
}

function onAnalysisPeriodChange() {
  const period = document.getElementById('analysis-period').value;
  applyAnalysisPeriod(period, period !== 'custom');
}

function onAnalysisCustomApply() {
  analysisState.from = document.getElementById('analysis-from').value || null;
  analysisState.to = document.getElementById('analysis-to').value || null;
  if (analysisState.from && analysisState.to && analysisState.from > analysisState.to) {
    alert('開始日が終了日より後になっています');
    return;
  }
  loadAnalysisData();
}

function onAnalysisTeamChange() {
  analysisState.teamFilter = document.getElementById('analysis-team').value;
  renderAnalysisMembers();
}

// ----------------------------------------
// データ取得
// ----------------------------------------

async function loadAnalysisData() {
  const personEl = document.getElementById('analysis-person');
  if (personEl) personEl.innerHTML = '<div class="card" style="text-align:center; color:#999;">読み込み中...</div>';

  const { data, error } = await supabase.rpc('get_analysis_summary', {
    p_from: analysisState.from,
    p_to: analysisState.to
  });

  if (error) {
    console.error('get_analysis_summary エラー:', error);
    if (personEl) {
      personEl.innerHTML = `<div class="card"><div class="message error">集計の取得に失敗しました: ${escapeHtml(error.message || '')}</div></div>`;
    }
    document.getElementById('analysis-members').innerHTML = '';
    document.getElementById('analysis-projects').innerHTML = '';
    return;
  }

  analysisState.summary = (data || []).map(normalizeAnalysisRow);

  renderAnalysisPerson();
  renderAnalysisMembers();
  await loadAnalysisProjects();
}

function normalizeAnalysisRow(r) {
  const num = v => (v === null || v === undefined) ? 0 : Number(v);
  return {
    user_uuid: r.user_uuid,
    user_name: r.user_name,
    role: r.role,
    team_id: r.team_id,
    team_name: r.team_name || '',
    main_count: num(r.main_count),
    main_with_target: num(r.main_with_target),
    main_achieved: num(r.main_achieved),
    main_target_minutes: num(r.main_target_minutes),
    main_actual_minutes: num(r.main_actual_minutes),
    main_total_minutes: num(r.main_total_minutes),
    sub_count: num(r.sub_count),
    sub_minutes: num(r.sub_minutes),
    own_minutes: num(r.own_minutes),
    // 点数はリーダー以上にだけ返る（それ以外は null）
    score_visible: r.score_count !== null && r.score_count !== undefined,
    score_count: num(r.score_count),
    score_technical_avg: r.score_technical_avg === null ? null : Number(r.score_technical_avg),
    score_attitude_avg: r.score_attitude_avg === null ? null : Number(r.score_attitude_avg)
  };
}

// ----------------------------------------
// 指標の計算
// ----------------------------------------

/**
 * 複数人の行を合算して指標を出す（1人分でもグループでも同じ計算）
 */
function aggregateAnalysisRows(rows) {
  const sum = key => rows.reduce((acc, r) => acc + r[key], 0);
  const mainCount = sum('main_count');
  const withTarget = sum('main_with_target');
  const achieved = sum('main_achieved');
  const targetMin = sum('main_target_minutes');
  const actualMin = sum('main_actual_minutes');
  const totalMin = sum('main_total_minutes');

  return {
    mainCount,
    withTarget,
    achieved,
    achievementRate: withTarget > 0 ? achieved / withTarget * 100 : null,
    consumptionRate: targetMin > 0 ? actualMin / targetMin * 100 : null,
    avgDiff: withTarget > 0 ? (actualMin - targetMin) / withTarget : null,
    avgActual: mainCount > 0 ? totalMin / mainCount : null,
    subCount: sum('sub_count'),
    subMinutes: sum('sub_minutes'),
    ownMinutes: sum('own_minutes'),
    people: rows.length
  };
}

/** 人数で割った「1人あたり」（件数・時間の比較用） */
function perPerson(value, people) {
  return people > 0 ? value / people : null;
}

// ----------------------------------------
// 表示用の書式
// ----------------------------------------

function fmtMinutes(min) {
  if (min === null || min === undefined || isNaN(min)) return '-';
  const sign = min < 0 ? '-' : '';
  const abs = Math.round(Math.abs(min));
  return `${sign}${Math.floor(abs / 60)}:${String(abs % 60).padStart(2, '0')}`;
}

function fmtDiff(min) {
  if (min === null || min === undefined || isNaN(min)) return '-';
  const rounded = Math.round(min);
  if (rounded === 0) return '±0:00';
  return (rounded > 0 ? '+' : '') + fmtMinutes(rounded);
}

function fmtPercent(v) {
  return (v === null || v === undefined || isNaN(v)) ? '-' : `${Math.round(v)}%`;
}

function fmtCount(v, digits = 0) {
  if (v === null || v === undefined || isNaN(v)) return '-';
  return digits > 0 ? v.toFixed(digits) : String(Math.round(v));
}

function diffColor(min) {
  if (min === null || min === undefined || isNaN(min)) return '#333';
  return min > 0 ? '#c62828' : '#2e7d32';
}

// ----------------------------------------
// 個人の実績（選択中の人）と比較
// ----------------------------------------

function renderAnalysisPerson() {
  const el = document.getElementById('analysis-person');
  if (!el) return;

  const rows = analysisState.summary;
  const me = getCurrentUser();
  const person = rows.find(r => r.user_uuid === analysisState.selectedUser)
    || rows.find(r => r.user_uuid === me.id);

  if (!person) {
    el.innerHTML = '<div class="card"><div class="message info">この期間に集計できるデータがありません。</div></div>';
    return;
  }
  analysisState.selectedUser = person.user_uuid;

  const p = aggregateAnalysisRows([person]);
  // 比較対象：メインで1件以上担当した人（担当なしの人を混ぜると平均が下がるため）
  const activeRows = rows.filter(r => r.main_count > 0 || r.sub_count > 0);
  const all = aggregateAnalysisRows(activeRows);
  const teamRows = person.team_id ? activeRows.filter(r => r.team_id === person.team_id) : [];
  const team = teamRows.length > 0 ? aggregateAnalysisRows(teamRows) : null;

  const isMe = person.user_uuid === me.id;
  const title = isMe ? 'あなたの実績' : `${escapeHtml(person.user_name)} さんの実績`;

  const line = (label, value, allValue, teamValue, note = '') => `
    <tr>
      <td style="padding:8px; color:#555;">${label}${note ? `<div style="font-size:11px; color:#999;">${note}</div>` : ''}</td>
      <td style="padding:8px; font-weight:bold; font-size:16px;">${value}</td>
      <td style="padding:8px; color:#666;">${teamValue}</td>
      <td style="padding:8px; color:#666;">${allValue}</td>
    </tr>`;

  const scoreBlock = person.score_visible ? `
    <p style="margin-top:12px; font-size:13px; color:#555;">
      上長評価（この期間・${person.score_count}件）：
      技術面 <strong>${person.score_technical_avg !== null ? person.score_technical_avg.toFixed(1) : '-'}</strong> ／
      対応面 <strong>${person.score_attitude_avg !== null ? person.score_attitude_avg.toFixed(1) : '-'}</strong>
      <span style="color:#999;">（5段階。リーダー・役員だけに表示）</span>
    </p>` : '';

  const backToMe = isMe ? '' :
    `<button class="btn btn-secondary" onclick="selectAnalysisUser('${me.id}')">自分の実績に戻る</button>`;

  el.innerHTML = `
    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <h3 style="margin:0;">${title}${person.team_name ? `<span style="font-size:13px; color:#888; font-weight:normal;">（${escapeHtml(person.team_name)}）</span>` : ''}</h3>
        ${backToMe}
      </div>
      <table style="width:100%; border-collapse:collapse; margin-top:10px;">
        <thead>
          <tr style="border-bottom:2px solid #eee; text-align:left; font-size:12px; color:#888;">
            <th style="padding:8px;">指標</th>
            <th style="padding:8px;">${isMe ? 'あなた' : escapeHtml(person.user_name)}</th>
            <th style="padding:8px;">${team ? `チーム（${teamRows.length}人）` : 'チーム'}</th>
            <th style="padding:8px;">全体（${all.people}人）</th>
          </tr>
        </thead>
        <tbody>
          ${line('目標達成率',
                 `${fmtPercent(p.achievementRate)} <span style="font-size:12px; color:#888; font-weight:normal;">(${p.achieved}/${p.withTarget}件)</span>`,
                 fmtPercent(all.achievementRate), team ? fmtPercent(team.achievementRate) : '-',
                 '目標時間以内に終えたメイン案件の割合')}
          ${line('目標との差（1件あたり）',
                 `<span style="color:${diffColor(p.avgDiff)}">${fmtDiff(p.avgDiff)}</span>`,
                 fmtDiff(all.avgDiff), team ? fmtDiff(team.avgDiff) : '-',
                 'プラスは目標より長くかかった')}
          ${line('消化率', fmtPercent(p.consumptionRate),
                 fmtPercent(all.consumptionRate), team ? fmtPercent(team.consumptionRate) : '-',
                 '実働 ÷ 目標。100%以下なら目標内')}
          ${line('メイン案件数', `${p.mainCount}件`,
                 `${fmtCount(perPerson(all.mainCount, all.people), 1)}件/人`,
                 team ? `${fmtCount(perPerson(team.mainCount, team.people), 1)}件/人` : '-')}
          ${line('案件あたりの実働', fmtMinutes(p.avgActual),
                 fmtMinutes(all.avgActual), team ? fmtMinutes(team.avgActual) : '-',
                 'メイン案件の実働の平均（サブ編集者の時間を含む）')}
          ${line('サブで関わった案件', `${p.subCount}件 / ${fmtMinutes(p.subMinutes)}`,
                 `${fmtCount(perPerson(all.subCount, all.people), 1)}件/人`,
                 team ? `${fmtCount(perPerson(team.subCount, team.people), 1)}件/人` : '-',
                 '件数 / 本人が入力した時間')}
          ${line('入力した編集時間の合計', fmtMinutes(p.ownMinutes),
                 `${fmtMinutes(perPerson(all.ownMinutes, all.people))}/人`,
                 team ? `${fmtMinutes(perPerson(team.ownMinutes, team.people))}/人` : '-')}
        </tbody>
      </table>
      ${scoreBlock}
    </div>`;
}

function selectAnalysisUser(userUuid) {
  analysisState.selectedUser = userUuid;
  renderAnalysisPerson();
  renderAnalysisMembers();
  loadAnalysisProjects();
  const el = document.getElementById('analysis-person');
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ----------------------------------------
// メンバー一覧（比較）
// ----------------------------------------

function filterAnalysisMembers(rows) {
  const f = analysisState.teamFilter;
  if (f === 'all') return rows;
  if (f === 'mine') return rows.filter(r => r.team_id && analysisState.myTeamIds.includes(r.team_id));
  if (f === 'none') return rows.filter(r => !r.team_id);
  return rows.filter(r => r.team_id === f);
}

function setAnalysisSort(key) {
  analysisState.sortKey = key;
  renderAnalysisMembers();
}

function renderAnalysisMembers() {
  const el = document.getElementById('analysis-members');
  if (!el) return;

  const rows = filterAnalysisMembers(analysisState.summary)
    .filter(r => r.main_count > 0 || r.sub_count > 0 || r.own_minutes > 0)
    .map(r => ({ row: r, m: aggregateAnalysisRows([r]) }));

  const showScores = analysisState.summary.some(r => r.score_visible);

  // 並び替え（値がないものは後ろ）
  const sorters = {
    name: (a, b) => a.row.user_name.localeCompare(b.row.user_name, 'ja'),
    achievement: (a, b) => (b.m.achievementRate ?? -1) - (a.m.achievementRate ?? -1),
    diff: (a, b) => (a.m.avgDiff ?? Infinity) - (b.m.avgDiff ?? Infinity),
    count: (a, b) => b.m.mainCount - a.m.mainCount,
    own: (a, b) => b.m.ownMinutes - a.m.ownMinutes,
    score: (a, b) => (b.row.score_technical_avg ?? -1) - (a.row.score_technical_avg ?? -1)
  };
  rows.sort(sorters[analysisState.sortKey] || sorters.name);

  const th = (label, key) => {
    const active = analysisState.sortKey === key;
    return `<th style="cursor:pointer; white-space:nowrap;" onclick="setAnalysisSort('${key}')">${label}${active ? ' ▼' : ''}</th>`;
  };

  const body = rows.length === 0
    ? `<tr><td colspan="${showScores ? 9 : 8}" style="text-align:center; color:#999;">この期間・対象に実績のある人はいません</td></tr>`
    : rows.map(({ row, m }) => {
        const selected = row.user_uuid === analysisState.selectedUser;
        return `
          <tr onclick="selectAnalysisUser('${row.user_uuid}')" style="${selected ? 'background:#e8f5e9;' : ''}">
            <td>${escapeHtml(row.user_name)}</td>
            <td>${escapeHtml(row.team_name || '-')}</td>
            <td>${m.mainCount}</td>
            <td>${fmtPercent(m.achievementRate)} <span style="color:#999; font-size:12px;">(${m.achieved}/${m.withTarget})</span></td>
            <td style="color:${diffColor(m.avgDiff)}">${fmtDiff(m.avgDiff)}</td>
            <td>${fmtMinutes(m.avgActual)}</td>
            <td>${m.subCount}件 / ${fmtMinutes(m.subMinutes)}</td>
            <td>${fmtMinutes(m.ownMinutes)}</td>
            ${showScores ? `<td>${row.score_count > 0
              ? `${row.score_technical_avg !== null ? row.score_technical_avg.toFixed(1) : '-'} / ${row.score_attitude_avg !== null ? row.score_attitude_avg.toFixed(1) : '-'}`
              : '-'}</td>` : ''}
          </tr>`;
      }).join('');

  el.innerHTML = `
    <div class="card">
      <h3>メンバーの比較</h3>
      <p style="font-size:12px; color:#777; margin:0 0 4px;">
        見出しをクリックすると並び替え、行をクリックするとその人の実績と案件を表示します。
      </p>
      <div style="overflow-x:auto;">
        <table class="results-table">
          <thead>
            <tr>
              ${th('名前', 'name')}
              <th>チーム</th>
              ${th('メイン案件', 'count')}
              ${th('目標達成率', 'achievement')}
              ${th('目標との差/件', 'diff')}
              <th>実働/件</th>
              <th>サブ</th>
              ${th('入力時間', 'own')}
              ${showScores ? th('評価 技術/対応', 'score') : ''}
            </tr>
          </thead>
          <tbody>${body}</tbody>
        </table>
      </div>
    </div>`;
}

// ----------------------------------------
// 選択中の人の案件一覧
// ----------------------------------------

/**
 * 使用技術の ID → 名前（無効にした技術も過去の案件で使われているので含める）
 */
async function getAnalysisTechNames() {
  if (analysisState.techNames) return analysisState.techNames;
  const { data, error } = await supabase.from('technologies').select('tech_id, tech_name');
  if (error) {
    console.error('technologies 取得エラー:', error);
    return {};
  }
  analysisState.techNames = Object.fromEntries((data || []).map(t => [t.tech_id, t.tech_name]));
  return analysisState.techNames;
}

async function loadAnalysisProjects() {
  const el = document.getElementById('analysis-projects');
  if (!el || !analysisState.selectedUser) return;

  el.innerHTML = '<div class="card" style="text-align:center; color:#999;">案件を読み込み中...</div>';

  const { data, error } = await supabase.rpc('get_analysis_projects', {
    p_user: analysisState.selectedUser,
    p_from: analysisState.from,
    p_to: analysisState.to
  });

  if (error) {
    console.error('get_analysis_projects エラー:', error);
    el.innerHTML = `<div class="card"><div class="message error">案件一覧の取得に失敗しました: ${escapeHtml(error.message || '')}</div></div>`;
    return;
  }

  const projects = data || [];
  const person = analysisState.summary.find(r => r.user_uuid === analysisState.selectedUser);
  const name = person ? person.user_name : '';

  // 使用技術の内訳（メイン案件）。案件には TECH-001 などのIDで入っているので、マスタで名前に直す
  const techNames = await getAnalysisTechNames();
  const techCount = {};
  projects.filter(p => p.involvement === 'main').forEach(p => {
    (p.technologies || []).forEach(id => {
      const t = techNames[id] || id;
      techCount[t] = (techCount[t] || 0) + 1;
    });
  });
  const techList = Object.entries(techCount).sort((a, b) => b[1] - a[1]);
  const techHtml = techList.length === 0 ? '' : `
    <p style="font-size:13px; color:#555; margin-top:12px;">
      使用技術（メイン案件・複数選択のため合計は案件数と一致しません）：
      ${techList.map(([t, c]) => `<span style="display:inline-block; background:#f1f8e9; border-radius:10px; padding:2px 10px; margin:2px;">${escapeHtml(t)} ${c}</span>`).join('')}
    </p>`;

  // 超過の大きい順（目標がない案件は後ろ）
  const withDiff = projects.map(p => {
    const hasTarget = p.target_minutes !== null && p.target_minutes > 0;
    return {
      ...p,
      hasTarget,
      diff: hasTarget ? p.actual_minutes - p.target_minutes : null,
      rate: hasTarget ? p.actual_minutes / p.target_minutes * 100 : null
    };
  });
  withDiff.sort((a, b) => {
    if (a.involvement !== b.involvement) return a.involvement === 'main' ? -1 : 1;
    return (b.diff ?? -Infinity) - (a.diff ?? -Infinity);
  });

  const body = withDiff.length === 0
    ? '<tr><td colspan="9" style="text-align:center; color:#999;">この期間に納品済みの案件はありません</td></tr>'
    : withDiff.map(p => `
        <tr style="cursor:default;">
          <td>${p.involvement === 'main' ? 'メイン' : '<span style="color:#888;">サブ</span>'}</td>
          <td style="white-space:nowrap;">${escapeHtml(p.actual_delivery_date || '')}</td>
          <td>${escapeHtml(p.project_name || '')}<div style="font-size:11px; color:#999;">${escapeHtml(p.project_code || '')}</div></td>
          <td>${escapeHtml(p.client_name || '')}</td>
          <td>${p.hasTarget ? fmtMinutes(p.target_minutes) : '<span style="color:#999;">なし</span>'}</td>
          <td>${fmtMinutes(p.actual_minutes)}</td>
          <td style="color:${diffColor(p.diff)}">${fmtDiff(p.diff)}</td>
          <td>${fmtPercent(p.rate)}</td>
          <td>${fmtMinutes(Number(p.own_minutes))}</td>
        </tr>`).join('');

  el.innerHTML = `
    <div class="card">
      <h3>${escapeHtml(name)} さんの案件（${projects.length}件）</h3>
      <p style="font-size:12px; color:#777; margin:0 0 4px;">
        メイン案件を目標超過の大きい順に並べています。実働・目標・差は案件全体の数字、「本人入力」はこの人が入力した時間です。
      </p>
      <div style="overflow-x:auto;">
        <table class="results-table">
          <thead>
            <tr>
              <th>担当</th><th>実納品日</th><th>案件</th><th>クライアント</th>
              <th>目標</th><th>実働</th><th>差</th><th>消化率</th><th>本人入力</th>
            </tr>
          </thead>
          <tbody>${body}</tbody>
        </table>
      </div>
      ${techHtml}
    </div>`;
}
