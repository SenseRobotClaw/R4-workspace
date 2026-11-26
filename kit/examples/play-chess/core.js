/* 棋种配置、局面转换和响应校验；纯逻辑，可在 Node 与 Qt 普通脚本中使用。 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ChessCore = api;
}(typeof window !== 'undefined' ? window : global, function () {
  'use strict';
  var games = [
    {id: 'xiangqi', name: '中国象棋', symbol: '帥', type: 'chinese-chess', format: 'xfen', sides: ['red', 'black'], first: 'red'},
    {id: 'go', name: '围棋', symbol: '●', type: 'go', format: 'stone-fen', sides: ['black', 'white'], first: 'black'},
    {id: 'gomoku', name: '五子棋', symbol: '五', type: 'gomoku', format: 'stone-fen', sides: ['black', 'white'], first: 'black'},
    {id: 'chess', name: '国际象棋', symbol: '♞', type: 'chess', format: 'fen', sides: ['white', 'black'], first: 'white'},
    {id: 'draughts', name: '国际跳棋', symbol: '◎', type: 'international-draughts', format: 'fen', sides: ['white', 'black'], first: 'white'}
  ];
  // 棋力名称为应用展示文案，按真实等级映射，不表示官方段位或 ELO 标定。
  var levelDescriptions = {
    xiangqi: ['楚河初探', '跃马扬威', '车行如风', '炮镇中军', '运筹帷幄', '攻守兼备', '纵横捭阖', '棋高一着', '棋冠群雄'],
    gomoku: ['初出茅庐', '崭露头角', '渐入佳境', '融会贯通', '炉火纯青', '运用自如', '出神入化', '傲视群雄', '登峰造极', '天人合一'],
    draughts: ['初踏棋盘', '轻跃启程', '连跳新秀', '巧布跳阵', '步步为营', '连环妙跃', '攻守皆通', '棋路纵横', '巅峰竞逐', '王者之跃'],
    go: ['星点初识', '布局新秀', '纹枰进阶', '收官妙手', '弈境登峰'],
    chess: ['初识棋阵', '跃马启程', '双象争辉', '王车协奏', '中局谋略', '弃子争先', '残局精研', '纵横棋坛', '巅峰对决', '王者加冕']
  };
  // 只为已知棋种和整数等级提供文案，未映射等级仍保留其原始数字。
  // 当前应用固定中国面积规则、白贴 7.5；原生 score 保留展示，按公告面积进行明确判定。
  function scoreDecision(value, config) {
    requireValue(config.game === 'go' && value && value.boardSize === config.profile.cols, '数子棋盘规格不匹配');
    var total = config.profile.cols * config.profile.rows;
    requireValue(Number.isFinite(value.blackArea) && Number.isFinite(value.whiteArea)
      && value.blackArea >= 0 && value.whiteArea >= 0 && value.blackArea + value.whiteArea <= total, '数子面积无效');
    var difference = value.blackArea - value.whiteArea - 7.5;
    var winner = difference > 0 ? 'black' : difference < 0 ? 'white' : '';
    return {outcome: !winner ? 'draw' : winner === config.humanSide ? 'win' : 'loss', winnerSide: winner,
      difference: difference, komi: 7.5, text: winner ? sideNames[winner] + '胜 ' + Math.abs(difference) + ' 目' : '和棋'};
  }
  function levelDescription(game, level) {
    var labels = levelDescriptions[game];
    return labels && Number.isInteger(level) ? labels[level - 1] || '' : '';
  }
  var sideNames = {red: '红方', black: '黑方', white: '白方'};

  function error(code, message) {
    var result = new Error(message);
    result.code = code;
    return result;
  }
  function requireValue(test, message, code) {
    if (!test) throw error(code || 'INVALID_RESPONSE', message);
  }
  function object(value, name) {
    requireValue(value && typeof value === 'object' && !Array.isArray(value), name + '不是对象');
    return value;
  }
  function text(value, name) {
    requireValue(typeof value === 'string' && value.length > 0 && value.length <= 4096
      && !/[\x00-\x1f]/.test(value), name + '无效');
    return value;
  }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function stable(value) {
    if (Array.isArray(value)) return '[' + value.map(function (item) { return item === undefined ? 'null' : stable(item); }).join(',') + ']';
    if (value && typeof value === 'object') return '{' + Object.keys(value).filter(function (key) { return value[key] !== undefined; }).sort().map(function (key) {
      return JSON.stringify(key) + ':' + stable(value[key]);
    }).join(',') + '}';
    return JSON.stringify(value);
  }
  function spec(id) {
    var found = games.find(function (item) { return item.id === id; });
    requireValue(found, '未知棋种', 'INVALID_ARGUMENT');
    return found;
  }
  function other(id, side) {
    var sides = spec(id).sides;
    requireValue(sides.indexOf(side) >= 0, '执方无效', 'INVALID_ARGUMENT');
    return side === sides[0] ? sides[1] : sides[0];
  }

  // 输入棋盘首段与确定尺寸；拒绝短行、多行、未知字符和超大空格游程。
  function board(value, rows, cols, id) {
    text(value, '局面');
    var lines = value.trim().split(/\s+/)[0].split('/');
    requireValue(lines.length === rows, '局面行数不匹配');
    var allowed = id === 'xiangqi' ? 'rnbakcpRNBAKCP' : id === 'chess'
      ? 'rnbqkpRNBQKP' : id === 'draughts' ? 'pPkK' : 'bw';
    return lines.map(function (line) {
      var cells = [];
      var tokens = line.match(/\d+|[^\d]/g) || [];
      tokens.forEach(function (token) {
        if (/^\d+$/.test(token)) {
          var count = Number(token);
          requireValue(count >= 1 && count <= cols, '空位数量无效');
          for (var i = 0; i < count; i += 1) cells.push('');
        } else {
          requireValue(allowed.indexOf(token) >= 0, '局面棋子编码无效');
          cells.push(token);
        }
        requireValue(cells.length <= cols, '局面超出棋盘');
      });
      requireValue(cells.length === cols, '局面列数不匹配');
      return cells;
    });
  }
  function encode(cells) {
    return cells.map(function (row) {
      var empty = 0;
      var line = '';
      row.forEach(function (piece) {
        if (!piece) empty += 1;
        else { if (empty) line += empty; empty = 0; line += piece; }
      });
      return line + (empty || '');
    }).join('/');
  }
  function validatePosition(position, config) {
    object(position, '引擎局面');
    requireValue(position.format === spec(config.game).format, '局面方言不匹配');
    board(position.value, config.profile.rows, config.profile.cols, config.game);
    object(position.metadata || {}, '局面元数据');
    if (config.game === 'xiangqi') requireValue(!/\s/.test(position.value), '中国象棋 xfen 只接受棋盘字段');
    if (config.game === 'chess') {
      requireValue(/^\S+ [wb] (?:-|K?Q?k?q?) (?:-|[a-h][36]) \d+ [1-9]\d*$/.test(position.value), '国际象棋需要完整六字段 FEN');
    }
    if (config.game === 'draughts') requireValue(/^\S+ [wb]$/.test(position.value), '跳棋需要行棋方字段');
    return position;
  }
  function sameBoard(a, b, config) {
    return encode(board(a.value, config.profile.rows, config.profile.cols, config.game))
      === encode(board(b.value, config.profile.rows, config.profile.cols, config.game));
  }

  function opening(config) {
    var profile = config.profile;
    var value;
    if (config.game === 'xiangqi') value = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR';
    else if (config.game === 'chess') value = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    else if (config.game === 'draughts') {
      var cells = [];
      var occupied = profile.rows === 10 ? 4 : 3;
      for (var y = 0; y < profile.rows; y += 1) {
        var row = [];
        for (var x = 0; x < profile.cols; x += 1) {
          row.push((x + y) % 2 === 1 ? (y < occupied ? 'p' : y >= profile.rows - occupied ? 'P' : '') : '');
        }
        cells.push(row);
      }
      value = encode(cells) + ' w';
    } else value = Array(profile.rows + 1).join(profile.cols + '/').slice(0, -1);
    return validatePosition({format: spec(config.game).format, value: value, metadata: {}}, config);
  }

  // 视觉只提供棋盘时，基于已确认历史补足国象 FEN；规则合法性仍由引擎判定。
  function chessFields(cells, previous) {
    var fields = previous.value.split(/\s+/);
    var before = board(previous.value, 8, 8, 'chess');
    var rights = fields[2];
    var reset = false;
    var ep = '-';
    for (var y = 0; y < 8; y += 1) {
      for (var x = 0; x < 8; x += 1) {
        if (before[y][x] === cells[y][x]) continue;
        if (before[y][x] && (before[y][x].toLowerCase() === 'p' || cells[y][x])) reset = true;
        if (before[y][x] === 'K') rights = rights.replace(/[KQ]/g, '');
        if (before[y][x] === 'k') rights = rights.replace(/[kq]/g, '');
        if (x === 0 && y === 7) rights = rights.replace('Q', '');
        if (x === 7 && y === 7) rights = rights.replace('K', '');
        if (x === 0 && y === 0) rights = rights.replace('q', '');
        if (x === 7 && y === 0) rights = rights.replace('k', '');
        if (before[y][x] === 'P' && y === 6 && !cells[y][x] && cells[4][x] === 'P') ep = String.fromCharCode(97 + x) + '3';
        if (before[y][x] === 'p' && y === 1 && !cells[y][x] && cells[3][x] === 'p') ep = String.fromCharCode(97 + x) + '6';
      }
    }
    return [fields[1] === 'w' ? 'b' : 'w', rights || '-', ep,
      reset ? 0 : Number(fields[4]) + 1, Number(fields[5]) + (fields[1] === 'b' ? 1 : 0)].join(' ');
  }
  function observed(nativeFen, previous, config, pass) {
    var cells = board(nativeFen, config.profile.rows, config.profile.cols, config.game);
    var value = encode(cells);
    if (config.game === 'chess') value += ' ' + chessFields(cells, previous);
    else if (config.game === 'draughts') value += previous.value.split(/\s+/)[1] === 'w' ? ' b' : ' w';
    return validatePosition({format: spec(config.game).format, value: value,
      metadata: pass ? {pass: true} : {}}, config);
  }

  // 参数来自同一引擎计划；实物执行用完整目标首段，特殊走法结构保留在棋谱中。
  function placement(config, position, scenario) {
    validatePosition(position, config);
    return {gameType: config.profile.gameType, profile: config.profile.profile,
      fenDialect: config.profile.fenDialect, targetFen: position.value.split(/\s+/)[0],
      humanType: config.humanSide, scenario: scenario || 'custom', collaborationMode: 'human-machine'};
  }
  function capabilities(response) {
    object(response, '能力目录');
    requireValue(Array.isArray(response.capabilities), '缺少能力列表');
    var map = {};
    response.capabilities.forEach(function (item) {
      if (item && typeof item.name === 'string') map[item.name] = item;
    });
    return map;
  }
  function available(map, name, method) {
    var item = map[name];
    return !!item && item.available === true && Array.isArray(item.actions)
      && item.actions.indexOf(method || name) >= 0;
  }
  function required(map, name, method) {
    requireValue(available(map, name, method), '缺少设备能力：' + name, 'NOT_SUPPORTED');
    return map[name];
  }

  function validProfile(item, game) {
    var supported = ['chinese-chess','go-9','go-13','go-19','gomoku-15','gomoku-19','chess','draughts-8','draughts-10'];
    return item && supported.indexOf(item.profile) >= 0 && item.gameType === game.type && typeof item.profile === 'string'
      && typeof item.fenDialect === 'string' && Number.isInteger(item.rows)
      && Number.isInteger(item.cols) && item.rows >= 8 && item.rows <= 19
      && item.cols >= 8 && item.cols <= 19 && Number.isInteger(item.boardMode)
      && item.boardMode >= 0 && item.boardMode <= 9;
  }
  function matchesSize(size, profile) {
    return size === profile.cols || (size && typeof size === 'object'
      && ((size.rows === profile.rows && size.cols === profile.cols)
        || (size.height === profile.rows && size.width === profile.cols)));
  }
  function catalog(response, profiles, map) {
    requireValue(response && Array.isArray(response.games) && profiles && Array.isArray(profiles.profiles), '棋种配置响应无效');
    return games.map(function (game) {
      var engine = response.games.find(function (item) { return item.game === game.id; });
      var sizes = engine && Array.isArray(engine.boardSizes) ? engine.boardSizes : [];
      var levels = engine && Array.isArray(engine.levels) ? engine.levels.filter(function (n) { return Number.isInteger(n) && n > 0 && n <= 100; }) : [];
      var formats = engine && engine.positionFormats;
      var sides = engine && engine.sideVocabulary;
      var options = profiles.profiles.filter(function (p) {
        var fixedSize = {xiangqi: 9, gomoku: 15, chess: 8, draughts: 10}[game.id];
        var observer = map['visionControl.initialize'];
        var supported = observer && observer.options && observer.options.profiles;
        return Array.isArray(supported) && supported.some(function (v) {
          return v.gameType === p.gameType && v.profile === p.profile && v.rows === p.rows && v.cols === p.cols;
        }) && validProfile(p, game) && (!fixedSize || p.cols === fixedSize)
          && sizes.some(function (n) { return matchesSize(n, p); });
      });
      // 原生 profile 公告顺序不固定；显示和动作索引共用按路数升序的列表。
      if (game.id === 'go') options.sort(function (a, b) { return a.cols - b.cols; });
      var reasons = [];
      if (!engine) reasons.push('引擎未公告此棋种');
      else if (engine.available !== true) reasons.push(engine.reason || '此棋种引擎不可用');
      if (!levels.length) reasons.push('未提供有效棋力等级');
      if (!options.length) reasons.push('没有匹配的棋盘规格');
      if (!Array.isArray(formats) || formats.indexOf(game.format) < 0) reasons.push('引擎局面格式不匹配');
      if (!Array.isArray(sides) || !game.sides.every(function (side) { return sides.indexOf(side) >= 0; })) reasons.push('引擎执方定义不匹配');
      if (!available(map, 'visionControl.initialize')) reasons.push('棋类视觉能力不可用');
      if (!available(map, 'piecePlacement.submit')) reasons.push('摆棋能力不可用');
      return {spec: game, engine: engine, profiles: options, levels: levels,
        available: !reasons.length, reason: reasons.join('；')};
    });
  }
  function validateMove(move, config) {
    object(move, '走法');
    requireValue(['coordinate', 'placement', 'path', 'pass'].indexOf(move.kind) >= 0, '未知走法类型');
    if (move.kind === 'pass') {
      requireValue(config.game === 'go', '当前棋种不支持停一手');
      return move;
    }
    requireValue(Array.isArray(move.steps) && move.steps.length >= 1 && move.steps.length <= 50, '走法路径无效');
    move.steps.forEach(function (p) {
      requireValue(p && Number.isInteger(p.x) && Number.isInteger(p.y) && p.x >= 0 && p.y >= 0
        && p.x < config.profile.cols && p.y < config.profile.rows, '走法坐标越界');
    });
    return move;
  }
  function terminal(result) {
    object(result, '引擎响应');
    if (!result.terminal) return null;
    object(result.terminal, '终局信息');
    requireValue(typeof result.terminal.ended === 'boolean', '终局信息缺少 ended');
    return result.terminal.ended ? result.terminal : null;
  }
  function time(ms) {
    var seconds = Math.max(0, Math.floor(ms / 1000));
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
      .map(function (n) { return n < 10 ? '0' + n : String(n); }).join(':');
  }
  // 只解释当前任务棋类中的合法整数；不从缺子列表、目标格或FEN推断动作。
  function jobPieceName(job, action, key) {
    var type = action[key], names, first;
    if (!Number.isInteger(type)) return '';
    if (job.gameType === 'chinese-chess') {
      first = 24;
      names = ['红帅','红仕','红相','红马','红车','红炮','红兵',
        '黑将','黑士','黑象','黑马','黑车','黑炮','黑卒'];
    } else if (job.gameType === 'chess') {
      first = 11;
      names = ['黑王','黑后','黑象','黑马','黑车','黑兵','白王','白后','白象','白马','白车','白兵'];
    } else if (job.gameType === 'international-draughts') {
      first = 39; names = ['白兵','白王','黑兵','黑王'];
    } else if (job.gameType === 'go' || job.gameType === 'gomoku') {
      first = 1; names = ['黑子','白子'];
    } else return '';
    return names[type - first] || '';
  }

  // 编译器已确认的来源棋子符号转类型；供子颜色必须来自当前引擎走法。
  function pieceClass(game, piece) {
    var symbols, first;
    if (game === 'xiangqi') { symbols = 'KABNRCPkabnrcp'; first = 24; }
    else if (game === 'chess') { symbols = 'kqbnrpKQBNRP'; first = 11; }
    else if (game === 'go' || game === 'gomoku') { symbols = 'bw'; first = 1; }
    else if (game === 'draughts') { symbols = 'PKpk'; first = 39; }
    else return 0;
    var index = typeof piece === 'string' && piece.length === 1 ? symbols.indexOf(piece) : -1;
    return index < 0 ? 0 : first + index;
  }

  // 只消费插件确认的短缺列表；整表校验并去重，避免错棋类或非法字段误报。
  function inventoryPieceNames(job, action) {
    var types = action && action.inventoryPieceClasses;
    if (!Array.isArray(types) || !types.length || types.length > 14) return '';
    var names = [];
    for (var i = 0; i < types.length; ++i) {
      var name = jobPieceName(job, {inventoryPieceClass: types[i]}, 'inventoryPieceClass');
      if (!name) return '';
      if (names.indexOf(name) < 0) names.push(name);
    }
    return names.join('、');
  }

  // 控制器与弹窗共用一段文案；阻挡、结果未知和无进展优先于旧缺子字段。
  function jobMessage(job) {
    job = job || {};
    var action = job.requiredAction || {};
    if (job.state === 'outcome-unknown') return '当前动作结果未知，请检查设备状态。';
    if (job.state === 'paused-obstruction') return '当前动作受到阻挡，请处理后继续。';
    if (action.reason === 'no-progress' || job.error && job.error.code === 'NO_PROGRESS')
      return '连续多轮无进展，请整理棋子和棋盒。';
    if (action.reason === 'repeated-empty-pick') {
      var current = jobPieceName(job, action, 'currentPieceClass');
      return '要抓的' + (current || '棋子') + '吸不上';
    }
    if (action.reason === 'inventory-missing' || job.error && job.error.code === 'INVENTORY_MISSING') {
      var name = inventoryPieceNames(job, action) || jobPieceName(job, action, 'currentPieceClass') ||
        jobPieceName(job, action, 'inventoryPieceClass');
      return '要抓的' + (name || '棋子') + '找不到';
    }
    return '请检查棋盘、棋盒和遮挡。处理后继续原任务。';
  }
  return {pieceClass: pieceClass, jobMessage: jobMessage, games: games, sideNames: sideNames, spec: spec, other: other, error: error,
    require: requireValue, object: object, text: text, clone: clone, stable: stable, board: board, encode: encode,
    opening: opening, observed: observed, validatePosition: validatePosition, sameBoard: sameBoard,
    placement: placement, capabilities: capabilities, available: available, required: required,
    scoreDecision: scoreDecision, levelDescription: levelDescription, catalog: catalog, validateMove: validateMove, terminal: terminal, time: time};
}));
