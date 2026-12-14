// ========================================
// API通信モジュール (Supabase版)
// ========================================

// ========================================
// ヘルパー関数
// ========================================

/**
 * エラーハンドリング
 */
function handleSupabaseError(error, context = '') {
  console.error(`Supabase error [${context}]:`, error);

  let message = 'エラーが発生しました';

  if (error.code === 'PGRST116') {
    message = 'データが見つかりませんでした';
  } else if (error.code === '23505') {
    message = '既に登録されているデータです';
  } else if (error.code === '23503') {
    message = '関連するデータが存在しません';
  } else if (error.message) {
    message = error.message;
  }

  return {
    success: false,
    message: message,
    error: error
  };
}

/**
 * 成功レスポンスを作成
 */
function createSuccessResponse(data, message = '処理が完了しました') {
  return {
    success: true,
    message: message,
    data: data
  };
}

// ========================================
// 認証API
// ========================================

/**
 * ログイン（Supabase Auth）
 */
async function login(email, password, rememberMe = false) {
  try {
    // メールアドレスを直接使用
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email,
      password: password
    });

    if (error) {
      console.error('Login error:', error);
      return {
        success: false,
        message: 'ログインに失敗しました: ' + error.message
      };
    }

    // ユーザー情報を取得
    const { data: userData, error: userError } = await supabase
      .from('users')
      .select('*')
      .eq('auth_user_id', data.user.id)
      .single();

    if (userError) {
      console.error('Get user data error:', userError);
      return {
        success: false,
        message: 'ユーザー情報の取得に失敗しました'
      };
    }

    // ユーザー情報を保存
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(userData));

    return {
      success: true,
      message: 'ログインしました',
      user: userData
    };

  } catch (error) {
    console.error('Login error:', error);
    return {
      success: false,
      message: 'ログインエラー: ' + error.message
    };
  }
}

/**
 * ログアウト
 */
async function logout() {
  try {
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error('Logout error:', error);
    }

    // ローカルストレージをクリア
    localStorage.removeItem(STORAGE_KEYS.USER);
    localStorage.removeItem(STORAGE_KEYS.TOKEN);

    return { success: true };
  } catch (error) {
    console.error('Logout error:', error);
    return { success: false };
  }
}

/**
 * セッション確認
 */
async function checkSession() {
  const { data: { session }, error } = await supabase.auth.getSession();

  if (error || !session) {
    return { success: false };
  }

  // ユーザー情報を取得
  const { data: userData, error: userError } = await supabase
    .from('users')
    .select('*')
    .eq('auth_user_id', session.user.id)
    .single();

  if (userError) {
    return { success: false };
  }

  // ユーザー情報を保存
  localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(userData));

  return {
    success: true,
    user: userData
  };
}

/**
 * 現在のユーザー情報を取得
 */
function getCurrentUser() {
  const userJson = localStorage.getItem(STORAGE_KEYS.USER);
  return userJson ? JSON.parse(userJson) : null;
}

// ========================================
// マスタデータAPI
// ========================================

/**
 * ユーザー一覧取得
 */
async function getUsers(roleFilter = null) {
  try {
    let query = supabase
      .from('users')
      .select('*')
      .eq('is_active', true)
      .order('name');

    if (roleFilter) {
      query = query.eq('role', roleFilter);
    }

    const { data, error } = await query;

    if (error) {
      return handleSupabaseError(error, 'getUsers');
    }

    return createSuccessResponse(data);
  } catch (error) {
    return handleSupabaseError(error, 'getUsers');
  }
}

/**
 * クライアント一覧取得
 */
async function getClients() {
  try {
    const { data, error } = await supabase
      .from('clients')
      .select('*')
      .eq('is_active', true)
      .order('client_name');

    if (error) {
      return handleSupabaseError(error, 'getClients');
    }

    return createSuccessResponse(data);
  } catch (error) {
    return handleSupabaseError(error, 'getClients');
  }
}

/**
 * ジャンル一覧取得
 */
async function getGenres() {
  try {
    const { data, error } = await supabase
      .from('genres')
      .select('*')
      .eq('is_active', true)
      .order('display_order');

    if (error) {
      return handleSupabaseError(error, 'getGenres');
    }

    return createSuccessResponse(data);
  } catch (error) {
    return handleSupabaseError(error, 'getGenres');
  }
}

/**
 * 技術一覧取得
 */
async function getTechnologies() {
  try {
    const { data, error } = await supabase
      .from('technologies')
      .select('*')
      .eq('is_active', true)
      .order('display_order');

    if (error) {
      return handleSupabaseError(error, 'getTechnologies');
    }

    return createSuccessResponse(data);
  } catch (error) {
    return handleSupabaseError(error, 'getTechnologies');
  }
}

/**
 * 作業項目一覧取得（統一リスト。見積内訳・編集時間の両方で使う）
 * 旧リスト estimate_items は 028 で廃止した
 */
async function getEditItems() {
  try {
    const { data, error } = await supabase
      .from('edit_items')
      .select('*')
      .eq('is_active', true)
      .order('display_order');

    if (error) {
      return handleSupabaseError(error, 'getEditItems');
    }

    return createSuccessResponse(data);
  } catch (error) {
    return handleSupabaseError(error, 'getEditItems');
  }
}

/**
 * 作業項目一覧取得（管理画面用。無効な項目も含む）
 */
async function getAllEditItems() {
  try {
    const { data, error } = await supabase
      .from('edit_items')
      .select('*')
      .order('is_active', { ascending: false })
      .order('display_order');

    if (error) {
      return handleSupabaseError(error, 'getAllEditItems');
    }

    return createSuccessResponse(data);
  } catch (error) {
    return handleSupabaseError(error, 'getAllEditItems');
  }
}

/**
 * 作業項目の追加・更新（管理者のみ。RLSで制限）
 * 時給を変えると、以後に見積内訳を保存した案件の目標時間が新しい時給で計算される。
 * 既存案件の目標時間は自動では変わらない。
 *
 * @param {Object} item - { id?(UUID), edit_item_name, hourly_rate, display_order, is_active }
 */
async function saveEditItem(item) {
  try {
    const values = {
      edit_item_name: item.edit_item_name,
      hourly_rate: item.hourly_rate,
      display_order: item.display_order,
      is_active: item.is_active
    };

    if (item.id) {
      const { data, error } = await supabase
        .from('edit_items')
        .update(values)
        .eq('id', item.id)
        .select();

      if (error) return handleSupabaseError(error, 'saveEditItem');
      // RLSで更新が許可されないと、エラーではなく0件更新になる
      if (!data || data.length === 0) {
        return { success: false, message: '更新できませんでした（権限がない可能性があります）' };
      }
      return createSuccessResponse(data[0], '作業項目を更新しました');
    }

    // 新規: ITEM-xxx の連番を振る
    const { data: existing, error: listError } = await supabase
      .from('edit_items')
      .select('edit_item_id')
      .like('edit_item_id', 'ITEM-%');

    if (listError) return handleSupabaseError(listError, 'saveEditItem');

    const maxNumber = (existing || []).reduce((max, row) => {
      const n = parseInt(String(row.edit_item_id).replace('ITEM-', ''), 10);
      return Number.isNaN(n) ? max : Math.max(max, n);
    }, 0);

    const { data, error } = await supabase
      .from('edit_items')
      .insert({ ...values, edit_item_id: 'ITEM-' + String(maxNumber + 1).padStart(3, '0') })
      .select();

    if (error) return handleSupabaseError(error, 'saveEditItem');
    return createSuccessResponse(data[0], '作業項目を追加しました');
  } catch (error) {
    return handleSupabaseError(error, 'saveEditItem');
  }
}

/**
 * 所属一覧取得
 */
async function getAffiliations() {
  try {
    const { data, error } = await supabase
      .from('affiliations')
      .select('*')
      .eq('is_active', true)
      .order('display_order');

    if (error) {
      // テーブルが存在しない場合は空配列を返す
      console.warn('getAffiliations error:', error);
      return createSuccessResponse([]);
    }

    return createSuccessResponse(data);
  } catch (error) {
    return createSuccessResponse([]);
  }
}

/**
 * チーム一覧取得
 */
async function getTeams() {
  try {
    const { data, error } = await supabase
      .from('teams')
      .select('*')
      .eq('is_active', true)
      .order('display_order');

    if (error) {
      console.warn('getTeams error:', error);
      return createSuccessResponse([]);
    }

    return createSuccessResponse(data);
  } catch (error) {
    return createSuccessResponse([]);
  }
}

/**
 * チームリーダー一覧取得（1チームに複数、1人が複数チーム兼務可）
 * @returns {Promise} data: [{ id, team_id, user_id, user_name }]
 */
async function getTeamLeaders() {
  try {
    const { data, error } = await supabase
      .from('team_leaders')
      .select('id, team_id, user_id, user:users(name)');

    if (error) {
      return handleSupabaseError(error, 'getTeamLeaders');
    }

    return createSuccessResponse((data || []).map(row => ({
      id: row.id,
      team_id: row.team_id,
      user_id: row.user_id,
      user_name: row.user?.name || ''
    })));
  } catch (error) {
    return handleSupabaseError(error, 'getTeamLeaders');
  }
}

/**
 * チームにリーダーを追加（管理者のみ。RLSで制限）
 * @param {string} teamUuid - teams.id
 * @param {string} userUuid - users.id
 */
async function addTeamLeader(teamUuid, userUuid) {
  try {
    const { error } = await supabase
      .from('team_leaders')
      .insert({ team_id: teamUuid, user_id: userUuid });

    if (error) {
      if (error.code === '23505') {
        return { success: false, message: 'このリーダーは既にこのチームに登録されています' };
      }
      return handleSupabaseError(error, 'addTeamLeader');
    }

    return createSuccessResponse(null, 'リーダーを追加しました');
  } catch (error) {
    return handleSupabaseError(error, 'addTeamLeader');
  }
}

/**
 * チームからリーダーを外す（管理者のみ。RLSで制限）
 * @param {string} teamLeaderId - team_leaders.id
 */
async function removeTeamLeader(teamLeaderId) {
  try {
    const { error } = await supabase
      .from('team_leaders')
      .delete()
      .eq('id', teamLeaderId);

    if (error) {
      return handleSupabaseError(error, 'removeTeamLeader');
    }

    return createSuccessResponse(null, 'リーダーを外しました');
  } catch (error) {
    return handleSupabaseError(error, 'removeTeamLeader');
  }
}

/**
 * 所属追加
 */
async function addAffiliation(affiliationName) {
  try {
    // affiliation_id生成
    const { data: existing } = await supabase
      .from('affiliations')
      .select('affiliation_id')
      .order('affiliation_id', { ascending: false })
      .limit(1);

    let newId;
    if (existing && existing.length > 0) {
      const lastNum = parseInt(existing[0].affiliation_id.replace('AFF-', ''));
      newId = 'AFF-' + String(lastNum + 1).padStart(4, '0');
    } else {
      newId = 'AFF-0001';
    }

    const { data, error } = await supabase
      .from('affiliations')
      .insert({
        affiliation_id: newId,
        affiliation_name: affiliationName
      })
      .select()
      .single();

    if (error) {
      return handleSupabaseError(error, 'addAffiliation');
    }

    return createSuccessResponse(data, '所属を追加しました');
  } catch (error) {
    return handleSupabaseError(error, 'addAffiliation');
  }
}

/**
 * チーム追加
 */
async function addTeam(teamName) {
  try {
    const { data: existing } = await supabase
      .from('teams')
      .select('team_id')
      .order('team_id', { ascending: false })
      .limit(1);

    let newId;
    if (existing && existing.length > 0) {
      const lastNum = parseInt(existing[0].team_id.replace('TEAM-', ''));
      newId = 'TEAM-' + String(lastNum + 1).padStart(4, '0');
    } else {
      newId = 'TEAM-0001';
    }

    const { data, error } = await supabase
      .from('teams')
      .insert({
        team_id: newId,
        team_name: teamName
      })
      .select()
      .single();

    if (error) {
      return handleSupabaseError(error, 'addTeam');
    }

    return createSuccessResponse(data, 'チームを追加しました');
  } catch (error) {
    return handleSupabaseError(error, 'addTeam');
  }
}

/**
 * 所属を削除
 */
async function deleteAffiliation(affiliationId) {
  try {
    // 使用中のユーザーがいるかチェック
    const { data: usedBy } = await supabase
      .from('users')
      .select('user_id')
      .eq('affiliation_id', affiliationId)
      .limit(1);

    if (usedBy && usedBy.length > 0) {
      return { success: false, message: 'この所属はユーザーに使用されているため削除できません' };
    }

    const { error } = await supabase
      .from('affiliations')
      .delete()
      .eq('id', affiliationId);

    if (error) {
      return handleSupabaseError(error, 'deleteAffiliation');
    }

    return createSuccessResponse(null, '所属を削除しました');
  } catch (error) {
    return handleSupabaseError(error, 'deleteAffiliation');
  }
}

/**
 * チームを削除
 */
async function deleteTeam(teamId) {
  try {
    // 使用中のユーザーがいるかチェック
    const { data: usedBy } = await supabase
      .from('users')
      .select('user_id')
      .eq('team_id', teamId)
      .limit(1);

    if (usedBy && usedBy.length > 0) {
      return { success: false, message: 'このチームはユーザーに使用されているため削除できません' };
    }

    const { error } = await supabase
      .from('teams')
      .delete()
      .eq('id', teamId);

    if (error) {
      return handleSupabaseError(error, 'deleteTeam');
    }

    return createSuccessResponse(null, 'チームを削除しました');
  } catch (error) {
    return handleSupabaseError(error, 'deleteTeam');
  }
}

// ========================================
// マイルストーン管理API
// ========================================

/**
 * マイルストーン工程タイプ一覧取得
 */
async function getMilestoneTypes() {
  try {
    const { data, error } = await supabase
      .from('milestone_types')
      .select('*')
      .eq('is_active', true)
      .order('display_order', { ascending: true });

    if (error) {
      return handleSupabaseError(error, 'getMilestoneTypes');
    }

    return createSuccessResponse(data || [], 'マイルストーンタイプ取得成功');
  } catch (error) {
    return handleSupabaseError(error, 'getMilestoneTypes');
  }
}

/**
 * マイルストーン工程タイプ追加
 */
async function addMilestoneType(typeName) {
  try {
    // 最大display_orderを取得
    const { data: existing } = await supabase
      .from('milestone_types')
      .select('display_order')
      .order('display_order', { ascending: false })
      .limit(1);

    const nextOrder = (existing && existing.length > 0) ? existing[0].display_order + 1 : 1;

    const { data, error } = await supabase
      .from('milestone_types')
      .insert({ type_name: typeName, display_order: nextOrder })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        return { success: false, message: 'この工程タイプは既に存在します' };
      }
      return handleSupabaseError(error, 'addMilestoneType');
    }

    return createSuccessResponse(data, '工程タイプを追加しました');
  } catch (error) {
    return handleSupabaseError(error, 'addMilestoneType');
  }
}

/**
 * 案件のマイルストーン一覧取得
 */
async function getProjectMilestones(projectId) {
  try {
    // TEXT形式のproject_idからUUIDを取得
    const { data: project } = await supabase
      .from('projects')
      .select('id')
      .eq('project_id', projectId)
      .single();

    if (!project) {
      return createSuccessResponse([], 'マイルストーンなし');
    }

    // confirmed_by JOINを試み、失敗したらシンプルなクエリにフォールバック
    let data, error;
    ({ data, error } = await supabase
      .from('project_milestones')
      .select('*, confirmed_user:users!project_milestones_confirmed_by_fkey(user_id, name)')
      .eq('project_id', project.id)
      .order('display_order', { ascending: true }));

    if (error) {
      // confirmed_byカラムが未追加の場合はシンプルクエリで再取得
      ({ data, error } = await supabase
        .from('project_milestones')
        .select('*')
        .eq('project_id', project.id)
        .order('display_order', { ascending: true }));

      if (error) {
        return handleSupabaseError(error, 'getProjectMilestones');
      }
    }

    // confirmed_userをフラット化
    const flattened = (data || []).map(m => ({
      ...m,
      confirmed_by_user_id: m.confirmed_user?.user_id || null,
      confirmed_by_name: m.confirmed_user?.name || null
    }));

    return createSuccessResponse(flattened, 'マイルストーン取得成功');
  } catch (error) {
    return handleSupabaseError(error, 'getProjectMilestones');
  }
}

/**
 * 複数案件のマイルストーン一括取得（タイムライン用）
 */
async function getMultipleProjectMilestones(projectUuids) {
  try {
    if (!projectUuids || projectUuids.length === 0) {
      return createSuccessResponse({});
    }

    const { data, error } = await supabase
      .from('project_milestones')
      .select('*')
      .in('project_id', projectUuids)
      .order('display_order', { ascending: true });

    if (error) {
      return handleSupabaseError(error, 'getMultipleProjectMilestones');
    }

    // project_idでグループ化
    const grouped = {};
    (data || []).forEach(m => {
      if (!grouped[m.project_id]) {
        grouped[m.project_id] = [];
      }
      grouped[m.project_id].push(m);
    });

    return createSuccessResponse(grouped);
  } catch (error) {
    return handleSupabaseError(error, 'getMultipleProjectMilestones');
  }
}

// confirmed_by / memo は後から追加したカラム（19番・20番のSQL）。
// 未適用の環境ではこれらを外して再試行するため、名前をまとめておく。
const OPTIONAL_MILESTONE_COLUMNS = ['confirmed_by', 'memo'];

function stripOptionalMilestoneColumns(row) {
  const copy = { ...row };
  OPTIONAL_MILESTONE_COLUMNS.forEach(column => delete copy[column]);
  return copy;
}

/**
 * マイルストーン保存（差分更新）
 *
 * 以前は「その案件の工程を全削除 → 画面の内容を全INSERT」だったが、
 * DELETEとINSERTが別々の通信のため、INSERTに失敗すると工程が全部消えていた。
 * 保存のたびにidと登録日時が変わるという問題もあった。
 *
 * 今は現在のDBの内容と画面の内容を突き合わせて、
 *   idがあり中身が変わった行 → UPDATE（変わっていない行は何もしない）
 *   idが無い行               → INSERT
 *   画面から消えた行         → DELETE
 * を出し分ける。1行だけ直したときはUPDATEが1本飛ぶだけになる。
 */
async function saveProjectMilestones(projectId, milestones) {
  try {
    // TEXT形式のproject_idからUUIDを取得
    const { data: project } = await supabase
      .from('projects')
      .select('id')
      .eq('project_id', projectId)
      .single();

    if (!project) {
      return { success: false, message: '案件が見つかりません' };
    }

    // 差分の基準になる、現在のDBの内容
    const { data: existingRows, error: fetchError } = await supabase
      .from('project_milestones')
      .select('*')
      .eq('project_id', project.id);

    if (fetchError) {
      return handleSupabaseError(fetchError, 'saveProjectMilestones');
    }

    const existing = existingRows || [];
    const existingById = new Map(existing.map(m => [m.id, m]));

    // 画面に残っていないidが削除対象
    const keptIds = new Set(milestones.map(m => m.id).filter(Boolean));
    const idsToDelete = existing.filter(m => !keptIds.has(m.id)).map(m => m.id);

    const rowsToInsert = [];
    const rowsToUpdate = [];

    milestones.forEach((m, index) => {
      const values = {
        milestone_name: m.milestone_name,
        planned_date: m.planned_date || null,
        completed_date: m.completed_date || null,
        confirmed_by: m.confirmed_by || null,
        memo: m.memo || null,
        display_order: index
      };

      // idはあるが対応するレコードが無い場合（他の人が消した等）は
      // 更新できないので、新規として入れ直す
      const current = m.id ? existingById.get(m.id) : null;
      if (!current) {
        rowsToInsert.push({ project_id: project.id, ...values });
        return;
      }

      const changed = Object.keys(values).some(key => (current[key] ?? null) !== values[key]);
      if (changed) {
        rowsToUpdate.push({ id: m.id, values: values });
      }
    });

    if (idsToDelete.length > 0) {
      const { error } = await supabase
        .from('project_milestones')
        .delete()
        .in('id', idsToDelete);

      if (error) {
        return handleSupabaseError(error, 'saveProjectMilestones(削除)');
      }
    }

    for (const row of rowsToUpdate) {
      let { error } = await supabase
        .from('project_milestones')
        .update(row.values)
        .eq('id', row.id);

      if (error) {
        ({ error } = await supabase
          .from('project_milestones')
          .update(stripOptionalMilestoneColumns(row.values))
          .eq('id', row.id));

        if (error) {
          return handleSupabaseError(error, 'saveProjectMilestones(更新)');
        }
      }
    }

    if (rowsToInsert.length > 0) {
      let { error } = await supabase
        .from('project_milestones')
        .insert(rowsToInsert);

      if (error) {
        ({ error } = await supabase
          .from('project_milestones')
          .insert(rowsToInsert.map(stripOptionalMilestoneColumns)));

        if (error) {
          return handleSupabaseError(error, 'saveProjectMilestones(追加)');
        }
      }
    }

    return createSuccessResponse(null, 'マイルストーンを保存しました');
  } catch (error) {
    return handleSupabaseError(error, 'saveProjectMilestones');
  }
}

/**
 * マイルストーンの完了/未完了をトグル
 */
async function toggleMilestoneComplete(milestoneId) {
  try {
    // 現在の状態を取得
    const { data: milestone, error: fetchError } = await supabase
      .from('project_milestones')
      .select('completed_date')
      .eq('id', milestoneId)
      .single();

    if (fetchError) {
      return handleSupabaseError(fetchError, 'toggleMilestoneComplete');
    }

    const newDate = milestone.completed_date ? null : new Date().toISOString().split('T')[0];

    const { data, error } = await supabase
      .from('project_milestones')
      .update({ completed_date: newDate })
      .eq('id', milestoneId)
      .select()
      .single();

    if (error) {
      return handleSupabaseError(error, 'toggleMilestoneComplete');
    }

    return createSuccessResponse(data, newDate ? '完了にしました' : '未完了に戻しました');
  } catch (error) {
    return handleSupabaseError(error, 'toggleMilestoneComplete');
  }
}

// ========================================
// クライアント管理API
// ========================================

/**
 * クライアント追加
 */
async function addClient(clientName, agencyName) {
  try {
    const user = getCurrentUser();
    if (!user) {
      return { success: false, message: 'ユーザー情報が取得できません' };
    }

    // クライアントID生成
    const { data: existingClients, error: countError } = await supabase
      .from('clients')
      .select('client_id')
      .order('client_id', { ascending: false })
      .limit(1);

    let newClientId;
    if (existingClients && existingClients.length > 0) {
      const lastId = existingClients[0].client_id;
      const lastNum = parseInt(lastId.replace('CLI-', ''));
      newClientId = 'CLI-' + String(lastNum + 1).padStart(4, '0');
    } else {
      newClientId = 'CLI-0001';
    }

    const { data, error } = await supabase
      .from('clients')
      .insert({
        client_id: newClientId,
        client_name: clientName,
        agency_name: agencyName,
        created_by: user.id
      })
      .select()
      .single();

    if (error) {
      return handleSupabaseError(error, 'addClient');
    }

    return createSuccessResponse(data, 'クライアントを追加しました');
  } catch (error) {
    return handleSupabaseError(error, 'addClient');
  }
}

/**
 * クライアント情報更新
 */
async function updateClientInfo(clientId, clientName, agencyName) {
  try {
    const { data, error } = await supabase
      .from('clients')
      .update({
        client_name: clientName,
        agency_name: agencyName
      })
      .eq('client_id', clientId)
      .select()
      .single();

    if (error) {
      return handleSupabaseError(error, 'updateClientInfo');
    }

    return createSuccessResponse(data, 'クライアント情報を更新しました');
  } catch (error) {
    return handleSupabaseError(error, 'updateClientInfo');
  }
}

/**
 * 案件の重複チェック（同一クライアント・同一案件名）
 */
async function checkDuplicateProject(clientId, projectName) {
  try {
    // client_idがテキスト形式の場合、UUIDに変換
    let clientUuid = clientId;
    if (clientId && typeof clientId === 'string' && !clientId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
      const { data: client } = await supabase
        .from('clients')
        .select('id')
        .eq('client_id', clientId)
        .single();
      if (client) clientUuid = client.id;
    }

    const { data, error } = await supabase
      .from('projects')
      .select('project_id')
      .eq('client_id', clientUuid)
      .eq('project_name', projectName);

    if (error) return { success: true, isDuplicate: false };

    return { success: true, isDuplicate: data && data.length > 0 };
  } catch (error) {
    return { success: true, isDuplicate: false };
  }
}

/**
 * 案件削除（下書きのみ）
 */
async function deleteProject(projectId) {
  try {
    const user = getCurrentUser();
    if (!user) {
      return { success: false, message: 'ユーザー情報が取得できません' };
    }

    // project_idからプロジェクト情報を取得
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, status, main_editor, estimate_pdf_url')
      .eq('project_id', projectId)
      .single();

    if (projectError || !project) {
      return { success: false, message: '案件が見つかりません' };
    }

    // ステータスチェック（下書きのみ削除可能）
    if (project.status !== 'draft') {
      return { success: false, message: '下書き状態の案件のみ削除できます' };
    }

    // 権限チェック（メイン編集者または管理者のみ）
    if (project.main_editor !== user.id && !user.is_admin) {
      return { success: false, message: '削除権限がありません' };
    }

    // 関連データの削除
    await supabase.from('estimate_breakdown').delete().eq('project_id', project.id);
    await supabase.from('edit_history').delete().eq('project_id', project.id);
    await supabase.from('completed_urls').delete().eq('project_id', project.id);

    // PDFの削除
    if (project.estimate_pdf_url) {
      await deletePdfFromStorage(project.estimate_pdf_url);
    }

    // プロジェクト本体の削除
    const { error: deleteError } = await supabase
      .from('projects')
      .delete()
      .eq('id', project.id);

    if (deleteError) {
      return handleSupabaseError(deleteError, 'deleteProject');
    }

    return createSuccessResponse(null, '案件を削除しました');
  } catch (error) {
    return handleSupabaseError(error, 'deleteProject');
  }
}

// ========================================
// ファイルアップロードAPI
// ========================================

/**
 * PDFファイルをSupabase Storageにアップロード
 */
async function uploadPdfToStorage(file, projectId) {
  try {
    if (!file) {
      return { success: false, message: 'ファイルが選択されていません' };
    }

    // ファイル名を生成（プロジェクトID_タイムスタンプ.pdf）
    const timestamp = new Date().getTime();
    const fileName = `${projectId}_${timestamp}.pdf`;
    const filePath = `${fileName}`;

    // Supabase Storageにアップロード
    const { error } = await supabase.storage
      .from('estimates')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false
      });

    if (error) {
      console.error('PDF upload error:', error);
      return { success: false, message: 'PDFのアップロードに失敗しました: ' + error.message };
    }

    // 公開URLを取得
    const { data: publicUrlData } = supabase.storage
      .from('estimates')
      .getPublicUrl(filePath);

    return {
      success: true,
      message: 'PDFをアップロードしました',
      url: publicUrlData.publicUrl,
      path: filePath
    };
  } catch (error) {
    console.error('uploadPdfToStorage error:', error);
    return { success: false, message: 'PDFのアップロードに失敗しました' };
  }
}

/**
 * 古いPDFファイルを削除
 */
async function deletePdfFromStorage(filePath) {
  try {
    if (!filePath) return { success: true };

    // URLからファイルパスを抽出
    let path = filePath;
    if (filePath.includes('estimates/')) {
      path = filePath.split('estimates/')[1];
    }

    const { error } = await supabase.storage
      .from('estimates')
      .remove([path]);

    if (error) {
      console.error('PDF delete error:', error);
      return { success: false, message: 'PDFの削除に失敗しました' };
    }

    return { success: true, message: 'PDFを削除しました' };
  } catch (error) {
    console.error('deletePdfFromStorage error:', error);
    return { success: false, message: 'PDFの削除に失敗しました' };
  }
}

// ========================================
// プロジェクト管理API
// ========================================

/**
 * 見積内訳から「編集費合計」と「編集目標時間」を算出する
 *
 * 目標時間は評価の主軸（目標と実働の差）に直結するため、
 * 案件の新規登録時（saveProject）と更新時（updateProject）の
 * 両方から必ずこの関数を通して算出する。
 * 片方だけで計算すると、見積を修正しても目標時間が古いままになる。
 *
 * @param {Array} estimateBreakdown - [{ estimate_item_id, amount }, ...]
 *        estimate_item_id は edit_items の edit_item_id（TEXT）またはUUID。
 *        ※ 見積内訳が参照するマスタは edit_items（命名と参照先が逆転している）
 * @returns {{ estimateTotal: number, targetHours: number }} targetHoursは分単位
 */
async function calculateEstimateTotals(estimateBreakdown) {
  const result = { estimateTotal: 0, targetHours: 0 };

  if (!Array.isArray(estimateBreakdown)) return result;

  result.estimateTotal = estimateBreakdown.reduce((sum, item) => sum + (item.amount || 0), 0);

  for (const item of estimateBreakdown) {
    if (!item.estimate_item_id || !item.amount) continue;

    // 見積項目の時給を取得（TEXTのIDで渡ってくる場合とUUIDで渡ってくる場合がある）
    const isUuid = typeof item.estimate_item_id === 'string' &&
      item.estimate_item_id.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

    const { data: editItem } = await supabase
      .from('edit_items')
      .select('hourly_rate')
      .eq(isUuid ? 'id' : 'edit_item_id', item.estimate_item_id)
      .single();

    const hourlyRate = editItem ? editItem.hourly_rate : 0;

    // 編集目標時間: (金額 ÷ 時給) × 60分
    if (hourlyRate > 0) {
      result.targetHours += Math.round((item.amount / hourlyRate) * 60);
    }
  }

  return result;
}

/**
 * プロジェクト保存
 */
async function saveProject(projectData) {
  try {
    const user = getCurrentUser();
    if (!user) {
      return { success: false, message: 'ユーザー情報が取得できません' };
    }

    // client_idがテキスト形式の場合、UUIDに変換
    let clientUuid = projectData.client_id;
    if (projectData.client_id && typeof projectData.client_id === 'string' && !projectData.client_id.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
      // client_idからUUIDを取得
      const { data: client } = await supabase
        .from('clients')
        .select('id')
        .eq('client_id', projectData.client_id)
        .single();

      if (!client) {
        return { success: false, message: 'クライアントが見つかりません' };
      }
      clientUuid = client.id;
    }

    // main_editor, director, sub_editorsがuser_id(TEXT)の場合、UUIDに変換
    let mainEditorUuid = projectData.main_editor;
    if (projectData.main_editor && projectData.main_editor !== '' && typeof projectData.main_editor === 'string' && !projectData.main_editor.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
      const { data: mainEditor } = await supabase
        .from('users')
        .select('id')
        .eq('user_id', projectData.main_editor)
        .single();
      if (mainEditor) mainEditorUuid = mainEditor.id;
    }

    // 空文字列またはnullの場合はエラー
    if (!mainEditorUuid || mainEditorUuid === '') {
      return { success: false, message: 'メイン編集者を選択してください' };
    }

    let directorUuid = null;
    if (projectData.director && projectData.director !== '' && typeof projectData.director === 'string' && !projectData.director.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
      const { data: director } = await supabase
        .from('users')
        .select('id')
        .eq('user_id', projectData.director)
        .single();
      if (director) directorUuid = director.id;
    } else if (projectData.director && projectData.director.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
      directorUuid = projectData.director;
    }

    // 外部ディレクターの場合、directorは空にして氏名（任意）だけを保存する
    const isExternalDirector = projectData.is_external_director === true;
    const externalDirectorName = isExternalDirector
      ? (projectData.external_director_name || '').trim() || null
      : null;

    // sub_editorsの変換
    let subEditorsUuids = [];
    if (projectData.sub_editors && projectData.sub_editors.length > 0) {
      for (const subEditor of projectData.sub_editors) {
        // 空文字列はスキップ
        if (!subEditor || subEditor === '') continue;

        if (typeof subEditor === 'string' && !subEditor.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
          const { data: user } = await supabase
            .from('users')
            .select('id')
            .eq('user_id', subEditor)
            .single();
          if (user) subEditorsUuids.push(user.id);
        } else {
          subEditorsUuids.push(subEditor);
        }
      }
    }

    // 見積合計と編集目標時間を計算（分単位）
    const { estimateTotal, targetHours } = await calculateEstimateTotals(projectData.estimate_breakdown);

    // プロジェクトID生成
    const { data: projectId } = await supabase.rpc('generate_project_id');

    // PDFアップロード処理
    let estimatePdfUrl = null;
    if (projectData.pdf_file) {
      const uploadResult = await uploadPdfToStorage(projectData.pdf_file, projectId);
      if (uploadResult.success) {
        estimatePdfUrl = uploadResult.url;
      } else {
        return { success: false, message: uploadResult.message };
      }
    }

    // 日付フィールドの検証（空文字列の場合はnullに変換）
    const registrationDate = projectData.registration_date && projectData.registration_date !== ''
      ? projectData.registration_date
      : new Date().toISOString().split('T')[0];

    const deliveryDate = projectData.delivery_date && projectData.delivery_date !== ''
      ? projectData.delivery_date
      : null;

    const { data, error } = await supabase
      .from('projects')
      .insert({
        project_id: projectId,
        client_id: clientUuid,
        project_name: projectData.project_name,
        agency_name: projectData.agency_name,
        registration_date: registrationDate,
        delivery_date: deliveryDate,
        main_editor: mainEditorUuid,
        sub_editors: subEditorsUuids,
        director: isExternalDirector ? null : directorUuid,
        is_external_director: isExternalDirector,
        external_director_name: externalDirectorName,
        genres: projectData.genres || [],
        technologies: projectData.technologies || [],
        estimate_pdf_url: estimatePdfUrl,
        estimate_number: projectData.estimate_number,
        // estimate_total は編集費内訳の自動合計
        // estimate_grand_total は編集費以外を含む見積書全体の合計（手入力）
        estimate_total: estimateTotal,
        estimate_grand_total: projectData.estimate_grand_total ?? null,
        target_hours: targetHours,
        file_storage_url: projectData.file_storage_url,
        other_notes: projectData.other_notes,
        status: 'draft',
        created_by: user.id
      })
      .select()
      .single();

    if (error) {
      return handleSupabaseError(error, 'saveProject');
    }

    // 見積内訳を保存
    // 失敗しても案件本体は保存済みなので、例外にせず結果に載せて画面で知らせる。
    let breakdownError = null;
    if (projectData.estimate_breakdown && projectData.estimate_breakdown.length > 0) {
      breakdownError = await replaceEstimateBreakdown(data.id, projectData.estimate_breakdown, false);
    }

    const response = createSuccessResponse(data, 'プロジェクトを保存しました');
    if (breakdownError) {
      response.breakdown_error = breakdownError;
    }
    return response;
  } catch (error) {
    return handleSupabaseError(error, 'saveProject');
  }
}

/**
 * 案件の見積内訳を保存する（新規登録・更新の共通処理）
 * 目標時間は内訳から計算するため、内訳が欠けると評価の数字がずれる。
 * 以前は失敗をconsoleに出すだけで、保存できていなくても「保存しました」と表示していた。
 *
 * 項目の解決（TEXT ID → UUID）は削除より前に済ませる。
 * 項目が見つからない時点で止めれば、既存の内訳を消したまま終わることがない。
 *
 * @param {string} projectUuid - projects.id
 * @param {Array<{estimate_item_id, amount}>} breakdown - estimate_item_id は edit_items の ID（命名が逆転している点に注意）
 * @param {boolean} deleteExisting - 既存の内訳を削除してから登録するか
 * @returns {Promise<string|null>} 失敗時はエラーメッセージ、成功時はnull
 */
async function replaceEstimateBreakdown(projectUuid, breakdown, deleteExisting) {
  try {
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const items = breakdown || [];

    // 1. 項目IDをまとめて解決
    const textIds = [...new Set(
      items.map(i => i.estimate_item_id).filter(id => id && !uuidPattern.test(id))
    )];
    const uuidByTextId = {};

    if (textIds.length > 0) {
      const { data: editItems, error: itemError } = await supabase
        .from('edit_items')
        .select('id, edit_item_id')
        .in('edit_item_id', textIds);

      if (itemError) {
        console.error('edit_items取得エラー:', itemError);
        return '見積項目の取得に失敗しました（見積内訳は変更されていません）';
      }

      (editItems || []).forEach(item => {
        uuidByTextId[item.edit_item_id] = item.id;
      });
    }

    const rows = [];
    for (const item of items) {
      const itemUuid = uuidPattern.test(item.estimate_item_id || '')
        ? item.estimate_item_id
        : uuidByTextId[item.estimate_item_id];

      if (!itemUuid) {
        return `見積項目が見つかりません: ${item.estimate_item_id}（見積内訳は変更されていません）`;
      }
      rows.push({ edit_item_id: itemUuid, amount: item.amount });
    }

    // 2. 既存の内訳を削除
    if (deleteExisting) {
      const { error: deleteError } = await supabase
        .from('estimate_breakdown')
        .delete()
        .eq('project_id', projectUuid);

      if (deleteError) {
        console.error('見積内訳削除エラー:', deleteError);
        return '既存の見積内訳の削除に失敗しました（見積内訳は変更されていません）';
      }
    }

    // 3. 登録（generate_breakdown_id は既存の最大値から採番するため、1行ずつ順に挿入する）
    for (let index = 0; index < rows.length; index++) {
      const { data: breakdownId, error: rpcError } = await supabase.rpc('generate_breakdown_id');

      if (rpcError || !breakdownId) {
        console.error('generate_breakdown_id エラー:', rpcError);
        return `見積内訳の登録に失敗しました（${index}/${rows.length}件まで登録済み）`;
      }

      const { error: insertError } = await supabase
        .from('estimate_breakdown')
        .insert({
          breakdown_id: breakdownId,
          project_id: projectUuid,
          edit_item_id: rows[index].edit_item_id,
          amount: rows[index].amount
        });

      if (insertError) {
        console.error('estimate_breakdown挿入エラー:', insertError);
        return `見積内訳の登録に失敗しました（${index}/${rows.length}件まで登録済み）: ${insertError.message}`;
      }
    }

    return null;
  } catch (error) {
    console.error('replaceEstimateBreakdown エラー:', error);
    return error.message || '見積内訳の保存中にエラーが発生しました';
  }
}

/**
 * プロジェクト更新
 */
async function updateProject(projectData) {
  try {
    // main_editor, director, sub_editorsをUUIDに変換（saveProjectと同様の処理）
    let mainEditorUuid = projectData.main_editor;
    if (projectData.main_editor && projectData.main_editor !== '' && typeof projectData.main_editor === 'string' && !projectData.main_editor.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
      const { data: mainEditor } = await supabase
        .from('users')
        .select('id')
        .eq('user_id', projectData.main_editor)
        .single();
      if (mainEditor) mainEditorUuid = mainEditor.id;
    }

    let directorUuid = null;
    if (projectData.director && projectData.director !== '' && typeof projectData.director === 'string' && !projectData.director.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
      const { data: director } = await supabase
        .from('users')
        .select('id')
        .eq('user_id', projectData.director)
        .single();
      if (director) directorUuid = director.id;
    } else if (projectData.director && projectData.director.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
      directorUuid = projectData.director;
    }

    // 外部ディレクターの場合、directorは空にして氏名（任意）だけを保存する
    const isExternalDirector = projectData.is_external_director === true;
    const externalDirectorName = isExternalDirector
      ? (projectData.external_director_name || '').trim() || null
      : null;

    let subEditorsUuids = [];
    if (projectData.sub_editors && projectData.sub_editors.length > 0) {
      for (const subEditor of projectData.sub_editors) {
        if (!subEditor || subEditor === '') continue;
        if (typeof subEditor === 'string' && !subEditor.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
          const { data: user } = await supabase
            .from('users')
            .select('id')
            .eq('user_id', subEditor)
            .single();
          if (user) subEditorsUuids.push(user.id);
        } else {
          subEditorsUuids.push(subEditor);
        }
      }
    }

    let assignedLeaderUuid = null;
    if (projectData.assigned_leader && projectData.assigned_leader !== '' && typeof projectData.assigned_leader === 'string' && !projectData.assigned_leader.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
      const { data: leader } = await supabase
        .from('users')
        .select('id')
        .eq('user_id', projectData.assigned_leader)
        .single();
      if (leader) assignedLeaderUuid = leader.id;
    } else if (projectData.assigned_leader && projectData.assigned_leader.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
      assignedLeaderUuid = projectData.assigned_leader;
    }

    // PDFアップロード処理（新しいファイルがある場合）
    let estimatePdfUrl = projectData.estimate_pdf_url; // 既存のURLを保持
    if (projectData.pdf_file) {
      // 古いPDFを削除
      if (projectData.estimate_pdf_url) {
        await deletePdfFromStorage(projectData.estimate_pdf_url);
      }

      // 新しいPDFをアップロード
      const uploadResult = await uploadPdfToStorage(projectData.pdf_file, projectData.project_id);
      if (uploadResult.success) {
        estimatePdfUrl = uploadResult.url;
      } else {
        return { success: false, message: uploadResult.message };
      }
    }

    // 見積内訳が渡された場合は、編集費合計と編集目標時間を再計算する。
    // ここを飛ばすと、案件詳細登録で見積内訳を直しても目標時間が
    // 新規登録時の値のまま残り、「目標と実働の差」が誤った値になる。
    const hasBreakdown = Array.isArray(projectData.estimate_breakdown);
    const recalculated = hasBreakdown
      ? await calculateEstimateTotals(projectData.estimate_breakdown)
      : null;

    // idまたはproject_idで更新対象を特定
    const isUuid = projectData.id && projectData.id.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

    console.log('プロジェクト更新データ:', {
      id: projectData.id,
      project_id: projectData.project_id,
      isUuid: isUuid,
      searchColumn: isUuid ? 'id' : 'project_id',
      searchValue: isUuid ? projectData.id : projectData.project_id,
      genres: projectData.genres,
      technologies: projectData.technologies,
      reflection: projectData.reflection,
      main_editor_message: projectData.main_editor_message
    });

    // まず更新前にデータが存在するか確認
    const { data: existingData, error: checkError } = await supabase
      .from('projects')
      .select('id, project_id')
      .eq(isUuid ? 'id' : 'project_id', isUuid ? projectData.id : projectData.project_id);

    console.log('既存データ確認:', { existingData, checkError });

    if (!existingData || existingData.length === 0) {
      return {
        success: false,
        message: `プロジェクトが見つかりません。検索条件: ${isUuid ? 'id' : 'project_id'} = ${isUuid ? projectData.id : projectData.project_id}`
      };
    }

    const updatePayload = {
      project_name: projectData.project_name,
      agency_name: projectData.agency_name,
      delivery_date: projectData.delivery_date,
      actual_delivery_date: projectData.actual_delivery_date,
      main_editor: mainEditorUuid,
      sub_editors: subEditorsUuids,
      director: isExternalDirector ? null : directorUuid,
      is_external_director: isExternalDirector,
      external_director_name: externalDirectorName,
      genres: projectData.genres || [],
      technologies: projectData.technologies || [],
      estimate_pdf_url: estimatePdfUrl,
      estimate_number: projectData.estimate_number,
      estimate_total: projectData.estimate_total,
      estimate_grand_total: projectData.estimate_grand_total ?? null,
      file_storage_url: projectData.file_storage_url,
      reflection: projectData.reflection,
      main_editor_message: projectData.main_editor_message,
      other_notes: projectData.other_notes,
      assigned_leader: assignedLeaderUuid
    };

    // 見積内訳から算出し直した値で上書きする。
    // 画面から送られてくる estimate_total ではなく、内訳の再計算結果を正とする。
    if (recalculated) {
      updatePayload.estimate_total = recalculated.estimateTotal;
      updatePayload.target_hours = recalculated.targetHours;
      console.log('目標時間を再計算:', recalculated);
    }

    const { data, error } = await supabase
      .from('projects')
      .update(updatePayload)
      .eq(isUuid ? 'id' : 'project_id', isUuid ? projectData.id : projectData.project_id)
      .select();

    console.log('更新結果:', { data, error, dataLength: data?.length });

    if (error) {
      console.error('プロジェクト更新エラー:', error);
      return handleSupabaseError(error, 'updateProject');
    }

    // 更新後のデータが返ってこない場合は、既存データを使用
    // (RLSポリシーでSELECT権限が制限されている可能性がある)
    let updatedProject;
    if (!data || data.length === 0) {
      console.warn('更新されたデータが返されませんでした。既存データを使用します。');
      updatedProject = existingData[0];
    } else {
      updatedProject = data[0];
    }

    console.log('プロジェクト更新成功:', updatedProject);

    // 見積内訳を更新（既存を削除して再登録）
    // 内訳が空になった場合も削除は行う。ここで抜けると、再計算した目標時間が0なのに
    // 内訳の行だけが残り、画面の表示と目標時間が食い違う。
    // 失敗しても案件本体は保存済みなので、例外にせず結果に載せて画面で知らせる。
    let breakdownError = null;
    if (hasBreakdown) {
      breakdownError = await replaceEstimateBreakdown(updatedProject.id, projectData.estimate_breakdown, true);
    }

    // 編集時間を登録（新規追加分）
    // 案件本体の更新は済んでいるため、ここでの失敗は例外にせず結果に載せて返す。
    // 画面側で必ず利用者に知らせる（以前は失敗をconsoleに出すだけで、
    // 入力した時間が保存されないまま「保存しました」と表示されていた）。
    let editTimeError = null;
    if (projectData.new_edit_times && projectData.new_edit_times.length > 0) {
      editTimeError = await insertNewEditTimes(updatedProject.id, projectData.new_edit_times);
    }

    // 完成品URLを更新（既存を削除して再登録）
    if (projectData.completed_urls && projectData.completed_urls.length > 0) {
      // 既存のURLを削除
      await supabase
        .from('completed_urls')
        .delete()
        .eq('project_id', updatedProject.id);

      // 新しいURLを登録
      for (const url of projectData.completed_urls) {
        const { data: urlId } = await supabase.rpc('generate_url_id');

        await supabase
          .from('completed_urls')
          .insert({
            url_id: urlId,
            project_id: updatedProject.id,
            url: url
          });
      }
    }

    const response = createSuccessResponse(updatedProject, 'プロジェクトを更新しました');
    if (editTimeError) {
      response.edit_time_error = editTimeError;
    }
    if (breakdownError) {
      response.breakdown_error = breakdownError;
    }
    return response;
  } catch (error) {
    return handleSupabaseError(error, 'updateProject');
  }
}

/**
 * プロジェクトを上長に申請
 */
async function submitProject(projectId, assignedLeader) {
  try {
    // project_idからUUIDを取得
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id')
      .eq('project_id', projectId)
      .single();

    if (projectError) throw projectError;

    // assigned_leaderをUUIDに変換
    const { data: leaderUser, error: leaderError } = await supabase
      .from('users')
      .select('id')
      .eq('user_id', assignedLeader)
      .single();

    if (leaderError) throw leaderError;

    // ステータスをsubmittedに更新
    // submitted_at は承認一覧やダッシュボードの「申請日」表示に使われるため必ず記録する
    const { error: updateError } = await supabase
      .from('projects')
      .update({
        status: 'submitted',
        assigned_leader: leaderUser.id,
        submitted_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('id', project.id);

    if (updateError) throw updateError;

    return createSuccessResponse(null, 'プロジェクトを上長に申請しました');
  } catch (error) {
    return handleSupabaseError(error, 'submitProject');
  }
}

/**
 * プロジェクト検索
 */
async function searchProjects(searchParams) {
  try {
    // client_id, main_editor, sub_editorをUUIDに変換
    let clientUuid = searchParams.client_id;
    if (searchParams.client_id && typeof searchParams.client_id === 'string' && !searchParams.client_id.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
      const { data: client } = await supabase
        .from('clients')
        .select('id')
        .eq('client_id', searchParams.client_id)
        .single();
      if (client) clientUuid = client.id;
    }

    let mainEditorUuid = searchParams.main_editor;
    if (searchParams.main_editor && typeof searchParams.main_editor === 'string' && !searchParams.main_editor.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
      const { data: user } = await supabase
        .from('users')
        .select('id')
        .eq('user_id', searchParams.main_editor)
        .single();
      if (user) mainEditorUuid = user.id;
    }

    let subEditorUuid = searchParams.sub_editor;
    if (searchParams.sub_editor && typeof searchParams.sub_editor === 'string' && !searchParams.sub_editor.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
      const { data: user } = await supabase
        .from('users')
        .select('id')
        .eq('user_id', searchParams.sub_editor)
        .single();
      if (user) subEditorUuid = user.id;
    }

    let query = supabase
      .from('projects')
      .select(`
        *,
        client:clients(client_name, agency_name),
        main_editor_user:users!main_editor(name),
        director_user:users!director(name)
      `);

    // フィルター条件を追加
    if (searchParams.agency_name) {
      query = query.ilike('agency_name', `%${searchParams.agency_name}%`);
    }
    if (clientUuid) {
      query = query.eq('client_id', clientUuid);
    }
    if (searchParams.project_name) {
      query = query.ilike('project_name', `%${searchParams.project_name}%`);
    }
    if (mainEditorUuid) {
      query = query.eq('main_editor', mainEditorUuid);
    }
    if (subEditorUuid) {
      query = query.contains('sub_editors', [subEditorUuid]);
    }
    if (searchParams.delivery_date) {
      query = query.eq('delivery_date', searchParams.delivery_date);
    }
    if (searchParams.delivery_date_from) {
      query = query.gte('delivery_date', searchParams.delivery_date_from);
    }
    if (searchParams.delivery_date_to) {
      query = query.lte('delivery_date', searchParams.delivery_date_to);
    }
    // statusは単一値と配列の両方を受け付ける
    // （複数ステータスを 'a,b' のような文字列で渡すと完全一致になり0件になるため）
    if (Array.isArray(searchParams.status)) {
      if (searchParams.status.length > 0) {
        query = query.in('status', searchParams.status);
      }
    } else if (searchParams.status) {
      query = query.eq('status', searchParams.status);
    }

    query = query.order('created_at', { ascending: false });

    const { data, error } = await query;

    if (error) {
      return handleSupabaseError(error, 'searchProjects');
    }

    // データ変換: ネストされたリレーションデータをフラット化
    const transformedData = data.map(project => ({
      ...project,
      client_name: project.client?.client_name || '',
      // agency_nameはprojectsテーブルのものを優先、なければclientsテーブルから
      agency_name: project.agency_name || project.client?.agency_name || '',
      main_editor_name: project.main_editor_user?.name || '',
      director_name: formatDirectorName(project)
    }));

    return createSuccessResponse(transformedData);
  } catch (error) {
    return handleSupabaseError(error, 'searchProjects');
  }
}

/**
 * 進行中の案件取得（編集時間登録用）
 * 編集作業中＝draft（下書き）と rejected（上長差戻し）の案件のみを対象とする。
 * 申請済み（submitted / leader_approved / executive_approved）の案件は
 * 編集時間を追加できないようにするため除外する。
 * - part_time: サブ編集者として登録されている案件
 * - staff: メイン/サブ編集者として登録されている案件
 * - leader: 全ての対象案件
 */
async function getInProgressProjects() {
  try {
    const user = getCurrentUser();
    if (!user) {
      return { success: false, message: 'ユーザー情報が取得できません' };
    }

    let query = supabase
      .from('projects')
      .select(`
        *,
        client:clients(client_name, agency_name)
      `)
      .in('status', ['draft', 'rejected']);

    // 権限に応じてフィルタリング
    if (user.role === 'part_time') {
      // アルバイト: サブ編集者として登録されている案件のみ
      query = query.contains('sub_editors', [user.id]);
    } else if (user.role === 'staff') {
      // 編集者: メイン/サブ編集者として登録されている案件
      query = query.or(`main_editor.eq.${user.id},sub_editors.cs.{${user.id}}`);
    }
    // leader/executiveの場合は全案件取得（フィルタなし）

    query = query.order('delivery_date', { ascending: true });

    const { data, error } = await query;

    if (error) {
      return handleSupabaseError(error, 'getInProgressProjects');
    }

    // データ変換: ネストされたリレーションデータをフラット化
    const transformedData = data.map(project => ({
      ...project,
      client_name: project.client?.client_name || '',
      // agency_nameはprojectsテーブルのものを優先、なければclientsテーブルから
      agency_name: project.agency_name || project.client?.agency_name || ''
    }));

    return createSuccessResponse(transformedData);
  } catch (error) {
    return handleSupabaseError(error, 'getInProgressProjects');
  }
}

/**
 * プロジェクト詳細取得
 * @param {string} projectId - project_id (TEXT形式: "PRJ-20260103-001") または id (UUID)
 */
async function getProjectDetail(projectId) {
  try {
    // UUIDかproject_idかを判定
    const isUuid = projectId && projectId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

    const { data: project, error } = await supabase
      .from('projects')
      .select(`
        *,
        client:clients(*),
        main_editor_user:users!main_editor(*),
        director_user:users!director(*),
        assigned_leader_user:users!assigned_leader(*)
      `)
      .eq(isUuid ? 'id' : 'project_id', projectId)
      .single();

    if (error) {
      return handleSupabaseError(error, 'getProjectDetail');
    }

    // 見積内訳を取得
    const { data: breakdown } = await supabase
      .from('estimate_breakdown')
      .select(`
        *,
        edit_item:edit_items(*)
      `)
      .eq('project_id', project.id);

    project.estimate_breakdown = breakdown || [];

    // 編集時間履歴を取得
    // 取得に失敗した場合はエラーにする。黙って空にすると実働時間が0と表示され、
    // 目標との差（評価の主軸）が誤って見えてしまう
    const { data: editHistory, error: editHistoryError } = await supabase
      .from('edit_history')
      .select(`
        *,
        edit_item_data:edit_items!edit_item(*),
        estimate_item_data:estimate_items!estimate_item(*),
        editor_user:users!editor(*)
      `)
      .eq('project_id', project.id)
      .order('date', { ascending: false });

    if (editHistoryError) throw editHistoryError;

    // 編集時間履歴のデータを平坦化
    // 028 以降の記録は edit_item（統一リスト）、それより前は estimate_item（旧リスト）を持つ
    project.edit_history = (editHistory || []).map(h => ({
      ...h,
      edit_item_name: h.edit_item_data?.edit_item_name
        || (h.estimate_item_data ? `${h.estimate_item_data.estimate_item_name}（旧）` : '-'),
      editor_name: h.editor_user?.name || '-'
    }));

    // 実働時間を計算（分単位）
    project.total_edit_hours = (editHistory || []).reduce((total, h) => total + (h.edit_time || 0), 0);

    // 完成品URLを取得
    const { data: completedUrls } = await supabase
      .from('completed_urls')
      .select('*')
      .eq('project_id', project.id);

    // 完成品URLのデータを平坦化（URLのみの配列に変換）
    project.completed_urls = (completedUrls || []).map(u => u.url);

    // サブ編集者の詳細情報を取得
    if (project.sub_editors && project.sub_editors.length > 0) {
      const { data: subEditorsData } = await supabase
        .from('users')
        .select('*')
        .in('id', project.sub_editors);

      project.sub_editors_data = subEditorsData || [];
      project.sub_editors_names = subEditorsData ? subEditorsData.map(u => u.name) : [];
      // フォーム用にuser_id配列に変換
      project.sub_editors = subEditorsData ? subEditorsData.map(u => u.user_id) : [];
    } else {
      project.sub_editors_data = [];
      project.sub_editors_names = [];
      project.sub_editors = [];
    }

    // フロントエンド用にデータを平坦化
    project.client_name = project.client?.client_name || '';
    project.client_id_text = project.client?.client_id || ''; // TEXT形式のclient_id
    // agency_nameはprojectsテーブルのものを優先、なければclientsテーブルから
    if (!project.agency_name && project.client?.agency_name) {
      project.agency_name = project.client.agency_name;
    }
    project.main_editor_name = project.main_editor_user?.name || '';
    project.main_editor_id = project.main_editor_user?.user_id || '';
    project.director_name = formatDirectorName(project);
    project.director_id = project.is_external_director
      ? EXTERNAL_DIRECTOR_VALUE
      : (project.director_user?.user_id || null);
    project.assigned_leader = project.assigned_leader_user?.user_id || null;
    project.assigned_leader_name = project.assigned_leader_user?.name || null;

    // ジャンルと技術のマスターデータを取得して名前配列を作成
    if (project.genres && project.genres.length > 0) {
      const { data: genresData } = await supabase
        .from('genres')
        .select('genre_id, genre_name')
        .in('genre_id', project.genres);

      project.genres_names = genresData ? genresData.map(g => g.genre_name) : [];
    } else {
      project.genres_names = [];
    }

    if (project.technologies && project.technologies.length > 0) {
      const { data: techData } = await supabase
        .from('technologies')
        .select('tech_id, tech_name')
        .in('tech_id', project.technologies);

      project.technologies_names = techData ? techData.map(t => t.tech_name) : [];
    } else {
      project.technologies_names = [];
    }

    return createSuccessResponse(project);
  } catch (error) {
    return handleSupabaseError(error, 'getProjectDetail');
  }
}

/**
 * 承認画面用のプロジェクト検索
 *
 * 承認ステータス未指定（「すべて」）の場合は、承認の対象になりうる
 * ステータスに限定する。下書きはまだ申請されていないため除外する。
 *
 * @param {Object} criteria - client_id / project_name / main_editor / status
 */
async function searchApprovalProjects(criteria) {
  const params = criteria || {};

  return await searchProjects({
    client_id: params.client_id,
    project_name: params.project_name,
    main_editor: params.main_editor,
    status: params.status
      ? params.status
      : ['submitted', 'rejected', 'leader_approved', 'executive_approved']
  });
}

/**
 * 承認用プロジェクト詳細取得（getProjectDetailと同じ）
 */
async function getProjectForApproval(projectId) {
  return await getProjectDetail(projectId);
}

/**
 * 上長評価を保存（承認・差戻し）
 */
async function saveLeaderEvaluation(evaluationData) {
  try {
    console.log('=== saveLeaderEvaluation ===');
    console.log('evaluationData:', evaluationData);

    // 現在のユーザー情報を取得
    const { data: authData } = await supabase.auth.getUser();
    console.log('Current auth user:', authData?.user);

    // project_idからUUIDと assigned_leader を取得
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, assigned_leader, status, main_editor')
      .eq('project_id', evaluationData.project_id)
      .single();

    console.log('project:', project);
    console.log('projectError:', projectError);

    if (projectError) throw projectError;

    // 評価を集計できる形で leader_evaluation に保存する（1案件1行、再評価は上書き）。
    // 案件の状態を変える前に保存する：ここで失敗すれば承認も行わず、
    // 「承認されたのに評価が残っていない」状態を作らない。
    const evaluator = getCurrentUser();
    const evaluation = evaluationData.evaluation || {};
    const { error: evaluationError } = await supabase
      .from('leader_evaluation')
      .upsert({
        evaluation_id: `EVAL-${evaluationData.project_id}`,
        project_id: project.id,
        evaluated_user: project.main_editor,
        decision: evaluationData.status === 'leader_approved' ? 'approved' : 'rejected',
        score_technical: evaluation.score_technical || null,
        score_attitude: evaluation.score_attitude || null,
        required_skills_tech: evaluation.required_skills_tech || null,
        required_skills_attitude: evaluation.required_skills_attitude || null,
        training_content_tech: evaluation.training_content_tech || null,
        training_content_attitude: evaluation.training_content_attitude || null,
        other_notes: evaluation.other_notes || null,
        created_by: evaluator ? evaluator.id : null,
        updated_at: new Date().toISOString()
      }, { onConflict: 'project_id' });

    if (evaluationError) throw evaluationError;

    // 更新データを準備
    const updateData = {
      status: evaluationData.status, // 'leader_approved' or 'rejected'
      leader_comment: evaluationData.leader_comment || null,
      leader_message: evaluationData.leader_message || null,
      updated_at: new Date().toISOString()
    };

    if (evaluationData.status === 'rejected') {
      // 差戻しの場合は理由を保存
      updateData.leader_rejection_reason = evaluationData.rejection_reason || null;
    } else {
      // 承認の場合は承認日時・承認者を記録する
      // （「上長からのフィードバック」一覧が leader_approved_at で絞り込むため必須）
      const currentUser = getCurrentUser();
      updateData.leader_approved_at = new Date().toISOString();
      updateData.leader_approved_by = currentUser ? currentUser.id : null;
      // 前回の差戻し理由が残ったままにならないようクリアする
      updateData.leader_rejection_reason = null;
    }

    console.log('updateData:', updateData);

    // プロジェクトを更新
    const { data: result, error: updateError } = await supabase
      .from('projects')
      .update(updateData)
      .eq('id', project.id);

    console.log('update result:', result);
    console.log('updateError:', updateError);

    if (updateError) throw updateError;

    const message = evaluationData.status === 'leader_approved' ? '承認しました' : '差戻しました';
    return createSuccessResponse(null, message);
  } catch (error) {
    console.error('saveLeaderEvaluation error:', error);
    return handleSupabaseError(error, 'saveLeaderEvaluation');
  }
}

/**
 * 案件の上長評価（点数など）を取得
 * leader_evaluation はRLSでリーダー・役員しか読めない。
 * それ以外のユーザーや、評価がまだ無い案件では data が null になる。
 *
 * @param {string} projectId - 案件番号（PRJ-...）
 */
async function getLeaderEvaluation(projectId) {
  try {
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id')
      .eq('project_id', projectId)
      .single();

    if (projectError) throw projectError;

    const { data, error } = await supabase
      .from('leader_evaluation')
      .select('*')
      .eq('project_id', project.id)
      .maybeSingle();

    if (error) throw error;

    return createSuccessResponse(data);
  } catch (error) {
    return handleSupabaseError(error, 'getLeaderEvaluation');
  }
}

// ========================================
// 編集時間登録API
// ========================================

/**
 * history_idを必要な件数だけ連番で生成
 * generate_history_idは既存データの最大値から採番するため、
 * 挿入前に複数回呼ぶと同じIDが返る。先頭のIDだけ取得して連番を振る。
 */
async function generateHistoryIds(count) {
  const { data: baseId, error: rpcError } = await supabase.rpc('generate_history_id');

  if (rpcError || !baseId) {
    console.error('generate_history_id エラー:', rpcError);
    return null;
  }

  // 例: HIS-20260818-001 → プレフィックス「HIS-20260818-」/ 開始番号 1 / 桁数 3
  const matched = String(baseId).match(/^(.*-)(\d+)$/);

  if (!matched) {
    console.error('history_idの形式が想定と異なります:', baseId);
    return null;
  }

  const prefix = matched[1];
  const digits = matched[2].length;
  const start = parseInt(matched[2], 10);

  return Array.from({ length: count }, (_, index) =>
    prefix + String(start + index).padStart(digits, '0')
  );
}

/**
 * 編集時間保存
 */
async function saveEditTime(editTimeData) {
  try {
    const user = getCurrentUser();
    if (!user) {
      return { success: false, message: 'ユーザー情報が取得できません' };
    }

    // editor_idをUUIDに変換
    let editorUuid = user.id;
    if (editTimeData.editor_id && editTimeData.editor_id !== user.user_id) {
      const { data: editor } = await supabase
        .from('users')
        .select('id')
        .eq('user_id', editTimeData.editor_id)
        .single();
      if (editor) editorUuid = editor.id;
    }

    const allHistories = [];

    // 各案件の編集履歴を処理
    for (const projectEdit of editTimeData.project_edits) {
      // project_idをUUIDに変換
      const { data: project } = await supabase
        .from('projects')
        .select('id')
        .eq('project_id', projectEdit.project_id)
        .single();

      if (!project) {
        return { success: false, message: `案件が見つかりません: ${projectEdit.project_id}` };
      }

      // 各編集履歴を処理
      for (const history of projectEdit.edit_history) {
        // 作業項目（edit_items の edit_item_id）をUUIDに変換
        const { data: editItem } = await supabase
          .from('edit_items')
          .select('id')
          .eq('edit_item_id', history.edit_item_id)
          .single();

        if (!editItem) {
          return { success: false, message: `作業項目が見つかりません: ${history.edit_item_id}` };
        }

        // 編集時間を分単位に変換（edit_hoursは10進数の時間）
        const editTimeMinutes = Math.round(history.edit_hours * 60);

        // history_idは挿入直前にまとめて採番する（ここで採番すると全行同じ値になる）
        allHistories.push({
          project_id: project.id,
          date: editTimeData.edit_date,
          editor: editorUuid,
          edit_item: editItem.id,
          edit_time: editTimeMinutes,
          memo: history.edit_memo || null
        });
      }
    }

    if (allHistories.length === 0) {
      return { success: false, message: '登録する編集時間がありません' };
    }

    return await insertEditHistoryRows(allHistories);
  } catch (error) {
    return handleSupabaseError(error, 'saveEditTime');
  }
}

/**
 * 案件詳細登録画面で追加された編集時間を保存
 * 編集時間登録画面（saveEditTime）と同じ一括挿入を使う。
 * 1件でも項目が解決できなければ1件も保存しない（一部だけ入って
 * 何が残ったか分からなくなるのを防ぎ、全件を入力し直せばよい状態にする）。
 *
 * @param {string} projectUuid - projects.id
 * @param {Array<{date, edit_item_id, edit_time, memo}>} editTimes - edit_item_id は edit_items の ID、edit_timeは分単位
 * @returns {Promise<string|null>} 失敗時はエラーメッセージ、成功時はnull
 */
async function insertNewEditTimes(projectUuid, editTimes) {
  try {
    const currentUser = getCurrentUser();
    if (!currentUser) {
      return 'ユーザー情報が取得できません';
    }

    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    // edit_item_id（TEXT）をUUIDに変換する。まとめて1回で引く
    const textIds = [...new Set(
      editTimes.map(t => t.edit_item_id).filter(id => id && !uuidPattern.test(id))
    )];
    const uuidByTextId = {};

    if (textIds.length > 0) {
      const { data: items, error: itemError } = await supabase
        .from('edit_items')
        .select('id, edit_item_id')
        .in('edit_item_id', textIds);

      if (itemError) {
        console.error('edit_items取得エラー:', itemError);
        return '作業項目の取得に失敗しました';
      }

      (items || []).forEach(item => {
        uuidByTextId[item.edit_item_id] = item.id;
      });
    }

    const rows = [];
    for (const editTime of editTimes) {
      const itemUuid = uuidPattern.test(editTime.edit_item_id || '')
        ? editTime.edit_item_id
        : uuidByTextId[editTime.edit_item_id];

      if (!itemUuid) {
        return `作業項目が見つかりません: ${editTime.edit_item_id}`;
      }

      rows.push({
        project_id: projectUuid,
        date: editTime.date,
        editor: currentUser.id,
        edit_item: itemUuid,
        edit_time: editTime.edit_time,
        memo: editTime.memo || null
      });
    }

    const result = await insertEditHistoryRows(rows);
    return result.success ? null : result.message;
  } catch (error) {
    console.error('insertNewEditTimes エラー:', error);
    return error.message || '編集時間の保存中にエラーが発生しました';
  }
}

/**
 * edit_historyへ一括挿入する（history_idは挿入直前にまとめて採番）
 * 一括insertなので、失敗時は1件も保存されない。
 * history_idが他ユーザーと衝突した場合は採番からやり直す。
 *
 * @param {Array} histories - history_idを除いたedit_historyの行
 */
async function insertEditHistoryRows(histories) {
  try {
    let lastError = null;

    for (let attempt = 0; attempt < 3; attempt++) {
      const historyIds = await generateHistoryIds(histories.length);

      if (!historyIds) {
        return { success: false, message: 'history_idの生成に失敗しました' };
      }

      const rows = histories.map((history, index) => ({
        history_id: historyIds[index],
        ...history
      }));

      const { data, error } = await supabase
        .from('edit_history')
        .insert(rows)
        .select();

      if (!error) {
        return createSuccessResponse(data, '編集時間を登録しました');
      }

      lastError = error;

      // 重複以外のエラーはリトライしても解消しない
      if (error.code !== '23505') {
        break;
      }
    }

    return handleSupabaseError(lastError, 'insertEditHistoryRows');
  } catch (error) {
    return handleSupabaseError(error, 'insertEditHistoryRows');
  }
}

// ========================================
// ダッシュボードAPI
// ========================================

/**
 * 納品済プロジェクト取得
 * @param {string} userId - ユーザーID
 * @param {string} dateFrom - 開始日
 * @param {string} dateTo - 終了日
 */
async function getCompletedProjects(userId, dateFrom, dateTo) {
  try {
    // userIdからUUIDを取得してmain_editorを正しくフィルター
    const { data: userRecord } = await supabase
      .from('users')
      .select('id')
      .eq('user_id', userId)
      .single();

    if (!userRecord) {
      return createSuccessResponse([]);
    }

    // actual_delivery_dateが入力されているプロジェクトを取得
    const { data, error } = await supabase
      .from('projects')
      .select(`
        *,
        client:clients(client_name, agency_name),
        main_editor_user:users!main_editor(user_id, name)
      `)
      .eq('main_editor', userRecord.id)
      .not('actual_delivery_date', 'is', null)
      .gte('delivery_date', dateFrom)
      .lte('delivery_date', dateTo)
      .order('delivery_date', { ascending: false });

    if (error) {
      return handleSupabaseError(error, 'getCompletedProjects');
    }

    // データ変換: ネストされたリレーションデータをフラット化
    const transformedData = (data || []).map(project => ({
      ...project,
      client_name: project.client?.client_name || '',
      agency_name: project.agency_name || project.client?.agency_name || '',
      main_editor_name: project.main_editor_user?.name || ''
    }));

    return createSuccessResponse(transformedData);
  } catch (error) {
    return handleSupabaseError(error, 'getCompletedProjects');
  }
}

// ========================================
// 通知API
// ========================================

/**
 * 通知一覧取得
 */
async function getNotifications(userId) {
  try {
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      return handleSupabaseError(error, 'getNotifications');
    }

    return createSuccessResponse(data);
  } catch (error) {
    return handleSupabaseError(error, 'getNotifications');
  }
}

// ========================================
// ユーザー管理API（管理者専用）
// ========================================

/**
 * 全ユーザー一覧取得
 */
async function getAllUsers() {
  try {
    const { data, error } = await supabase
      .from('users')
      .select(`
        *,
        affiliation:affiliations(affiliation_id, affiliation_name),
        team:teams(team_id, team_name)
      `)
      .order('created_at', { ascending: false });

    if (error) {
      return handleSupabaseError(error, 'getAllUsers');
    }

    // データ変換: リレーションデータをフラット化
    const transformedData = (data || []).map(u => ({
      ...u,
      affiliation_name: u.affiliation?.affiliation_name || '',
      team_name: u.team?.team_name || ''
    }));

    return createSuccessResponse(transformedData);
  } catch (error) {
    return handleSupabaseError(error, 'getAllUsers');
  }
}

/**
 * ユーザー追加
 */
async function addUser(userData) {
  try {
    const currentUser = getCurrentUser();
    if (!currentUser || !currentUser.is_admin) {
      return { success: false, message: '管理者権限が必要です' };
    }

    // PostgreSQL関数を使用してユーザー登録
    // この関数はauth.usersとusersテーブルの両方にデータを登録します
    const { data: result, error: rpcError } = await supabase.rpc('register_new_user', {
      p_user_id: userData.user_id,
      p_user_name: userData.name,
      p_email: userData.email,
      p_password: userData.password,
      p_role: userData.role,
      p_is_editor: userData.is_editor || false,
      p_is_admin: userData.is_admin || false
    });

    if (rpcError) {
      return handleSupabaseError(rpcError, 'addUser - register_new_user');
    }

    // 関数からの結果を確認
    if (!result || !result.success) {
      return {
        success: false,
        message: result?.message || 'ユーザー登録に失敗しました'
      };
    }

    return {
      success: true,
      message: result.message,
      data: { id: result.user_id }
    };
  } catch (error) {
    return handleSupabaseError(error, 'addUser');
  }
}

/**
 * ユーザー情報更新
 */
async function updateUser(userId, userData) {
  try {
    const currentUser = getCurrentUser();
    if (!currentUser || !currentUser.is_admin) {
      return { success: false, message: '管理者権限が必要です' };
    }

    const updateData = {
      name: userData.name,
      role: userData.role,
      is_editor: userData.is_editor,
      is_admin: userData.is_admin,
      is_active: userData.is_active,
      affiliation_id: userData.affiliation_id || null,
      team_id: userData.team_id || null
    };

    const { data, error } = await supabase
      .from('users')
      .update(updateData)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) {
      return handleSupabaseError(error, 'updateUser');
    }

    return createSuccessResponse(data, 'ユーザー情報を更新しました');
  } catch (error) {
    return handleSupabaseError(error, 'updateUser');
  }
}

/**
 * ユーザーパスワードリセット（管理者のみ）
 *
 * supabase.auth.admin.updateUserById() は service_role キーを必要とするが、
 * 公開フロントエンドには anon key しか置けないため使えない。
 * 管理者チェック付きの SECURITY DEFINER 関数(021)をRPCで呼ぶ。
 * 権限の最終判定はサーバー側で行われるため、下のチェックはUI用の早期リターン。
 */
async function resetUserPassword(userId, newPassword) {
  try {
    const currentUser = getCurrentUser();
    if (!currentUser || !currentUser.is_admin) {
      return { success: false, message: '管理者権限が必要です' };
    }

    const { data, error } = await supabase.rpc('admin_reset_user_password', {
      p_user_id: userId,
      p_new_password: newPassword
    });

    if (error) {
      return handleSupabaseError(error, 'resetUserPassword');
    }

    // 関数は { success, message } のjsonbを返す
    if (!data || !data.success) {
      return {
        success: false,
        message: (data && data.message) || 'パスワードのリセットに失敗しました'
      };
    }

    return createSuccessResponse(null, data.message);
  } catch (error) {
    return handleSupabaseError(error, 'resetUserPassword');
  }
}

/**
 * ユーザー削除（論理削除）
 */
async function deleteUser(userId) {
  try {
    const currentUser = getCurrentUser();
    if (!currentUser || !currentUser.is_admin) {
      return { success: false, message: '管理者権限が必要です' };
    }

    // 自分自身は削除できない
    if (currentUser.user_id === userId) {
      return { success: false, message: '自分自身は削除できません' };
    }

    const { data, error } = await supabase
      .from('users')
      .update({ is_active: false })
      .eq('user_id', userId)
      .select()
      .single();

    if (error) {
      return handleSupabaseError(error, 'deleteUser');
    }

    return createSuccessResponse(data, 'ユーザーを無効化しました');
  } catch (error) {
    return handleSupabaseError(error, 'deleteUser');
  }
}
