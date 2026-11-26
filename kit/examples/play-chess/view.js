/* 页面与模态框渲染、焦点导航；只派发动作，不直接调用 SDK。 */
(function (root) {
  'use strict';
  var C = root.ChessCore;
  var IMAGE_ASSETS = [
    {key: 'go-board-9', src: './assets/go-board-9-v1.png', count: 1},
    {key: 'go-board-13', src: './assets/go-board-13-v1.png', count: 1},
    {key: 'go-board-19', src: './assets/go-board-19-v1.png', count: 1},
    {key: 'go-gates-two', src: './assets/go-gates-two-v1.png', count: 1},
    {key: 'go-gates', src: './assets/go-gates-v1.png', count: 1},
    {key: 'rings', src: './assets/five-rings-v2.png', count: 1},
    {key: 'pieces', src: './assets/side-pieces-v1.png', count: 2},
    {key: 'clock-pieces', src: './assets/side-pieces-clock-v1.png', count: 2},
    {key: 'clock-panels', src: './assets/clock-panels-v1.png', count: 1}
  ];
  function escape(value) {
    return String(value === undefined || value === null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch];
    });
  }
  function button(action, label, options) {
    options = options || {};
    return '<button type="button" data-action="' + escape(action) + '" data-key="' + escape(action)
      + '" class="' + escape(options.className || '') + '"'
      + (options.style ? ' style="' + escape(options.style) + '"' : '')
      + (options.ariaLabel ? ' aria-label="' + escape(options.ariaLabel) + '"' : '')
      + (options.disabled ? ' disabled' : '') + (options.unavailable ? ' aria-disabled="true"' : '') + (options.selected ? ' aria-pressed="true"' : '')
      + '>' + label + '</button>';
  }
  function imageSlot(key, className, style) {
    return '<span data-image-asset="' + escape(key) + '" data-image-class="' + escape(className || '') + '"'
      + (style ? ' data-image-style="' + escape(style) + '"' : '') + '></span>';
  }
  function View(element, dispatch) {
    this.element = element;
    this.dispatch = dispatch;
    this.lastDialog = '';
    this.clockKey = '';
    this.goRenderKey = '';
    this.modalMarkup = '';
    this.assetNodes = {};
    this.assetCache = null;
    this.assetsReady = null;
    var self = this;
    AppLifecycle.page().listen.bind(null, element)('click', function (event) {
      var target = event.target.closest('button[data-action]');
      if (target && !target.disabled) {
        target.focus();
        dispatch(target.getAttribute('data-action'));
      }
    });
  }
  // 启动时一次性加载并解码全部界面图片；节点在页面和常驻资源池之间移动，不被销毁。
  View.prototype.preloadAssets = function () {
    if (this.assetsReady) return this.assetsReady;
    var cache = document.createElement('div');
    cache.id = 'image-asset-cache';
    cache.className = 'image-asset-cache';
    cache.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cache);
    this.assetCache = cache;
    var self = this;
    var pending = [];
    IMAGE_ASSETS.forEach(function (asset) {
      self.assetNodes[asset.key] = [];
      for (var i = 0; i < asset.count; i++) {
        var node = document.createElement('img');
        node.alt = '';
        node.draggable = false;
        node.setAttribute('data-asset-key', asset.key);
        self.assetNodes[asset.key].push(node);
        cache.appendChild(node);
        pending.push(new Promise(function (resolve, reject) {
          node.onload = function () { resolve(); };
          node.onerror = function () { reject(new Error('界面图片加载失败：' + node.src)); };
        }));
        node.src = asset.src;
      }
    });
    this.assetsReady = Promise.all(pending);
    return this.assetsReady;
  };
  View.prototype.parkAssets = function () {
    var cache = this.assetCache;
    if (!cache) return;
    Object.keys(this.assetNodes).forEach(function (key) {
      this.assetNodes[key].forEach(function (node) {
        node.removeAttribute('class');
        node.removeAttribute('style');
        cache.appendChild(node);
      });
    }, this);
  };
  View.prototype.hydrateAssets = function () {
    var used = {};
    var self = this;
    Array.prototype.slice.call(this.element.querySelectorAll('[data-image-asset]')).forEach(function (slot) {
      var key = slot.getAttribute('data-image-asset');
      var index = used[key] || 0;
      var node = self.assetNodes[key] && self.assetNodes[key][index];
      if (!node) throw new Error('图片资源节点不足：' + key);
      used[key] = index + 1;
      node.className = slot.getAttribute('data-image-class') || '';
      node.setAttribute('style', slot.getAttribute('data-image-style') || '');
      slot.parentNode.replaceChild(node, slot);
    });
  };
  View.prototype.render = function (ui, state, mock) {
    var previousPage = this.element.getAttribute('data-page');
    this.describeState(ui, state, mock);
    var focusKey = this.initialFocus(ui, state, previousPage);
    var scroll = this.element.querySelector('.content');
    var top = scroll ? scroll.scrollTop : 0;
    var hadModal = !!this.element.querySelector('.dialog');
    var modal = this.modal(ui, state, mock);
    if (modal && !hadModal) this.returnFocus = focusKey;
    if (!modal && hadModal && this.returnFocus) focusKey = this.returnFocus;
    var clockKey = state.page === 'clock' ? JSON.stringify([state.config.game,
      state.config.profile.profile, state.config.level, state.config.humanSide]) : '';
    var selectedGo = state.page === 'config' && ui.config
      ? ui.catalog.find(function (entry) { return entry.spec.id === ui.config.game; }) : null;
    var goKey = selectedGo ? ui.config.game + ':' + ui.config.profile.profile + ':' + selectedGo.levels.join(',') : '';
    var retainGo = goKey && goKey === this.goRenderKey && !modal && this.element.querySelector('.go-level-track');
    var retainClock = clockKey && clockKey === this.clockKey && this.element.querySelector('.clock-layout');
    if (retainClock) {
      // 摆棋轮询、忙碌态、回合及菜单变化均保留棋钟和全部图片节点。
      if (modal !== this.modalMarkup) {
        var overlay = this.element.querySelector('.overlay');
        if (overlay) overlay.parentNode.removeChild(overlay);
        if (modal) this.element.insertAdjacentHTML('beforeend', modal);
      }
      var contentNode = this.element.querySelector('.content');
      if (modal) contentNode.setAttribute('aria-hidden', 'true');
      else contentNode.removeAttribute('aria-hidden');
    } else if (!retainGo) this.mount(ui, state, mock, modal);
    this.clockKey = clockKey;
    this.goRenderKey = goKey;
    this.modalMarkup = modal;
    if (clockKey) this.updateClock(state);
    var newScroll = this.element.querySelector('.content');
    if (newScroll) newScroll.scrollTop = top;
    var scope = this.scope();
    var found = Array.prototype.slice.call(scope.querySelectorAll('button:not([disabled])')).find(function (el) {
      return el.getAttribute('data-key') === focusKey;
    });
    if (found) {
      if (goKey) this.showGoLevel(found);
      found.focus({preventScroll: true});
    }
    else {
      var first = scope.querySelector('.content button:not([disabled])') || scope.querySelector('button:not([disabled])');
      if (first) first.focus();
    }
    this.tick(state);
  };
  // 更新可观察状态和输入门禁；属性变化不替换页面节点。
  View.prototype.describeState = function (ui, state, mock) {
    this.element.setAttribute('data-page', state.page);
    this.element.setAttribute('data-phase', state.phase);
    this.element.setAttribute('data-ply', state.ply);
    this.element.setAttribute('data-can-confirm', String(state.phase === 'human' && !state.busy && !state.error && !state.menu && !state.dialog && !state.suspended));
    if (state.config) {
      this.element.setAttribute('data-game', state.config.game);
      this.element.setAttribute('data-profile', state.config.profile.profile);
      this.element.setAttribute('data-level', state.config.level);
      this.element.setAttribute('data-human-side', state.config.humanSide);
    }
    this.element.setAttribute('data-connection-state', ui.loading ? 'loading' : ui.failed ? 'unavailable' : 'ready');
    this.element.setAttribute('data-runtime-mode', mock ? 'mock' : ui.device && ui.device.runtimeMode || 'unavailable');
    this.element.classList.toggle('is-games-screen', state.page === 'games');
  };
  View.prototype.initialFocus = function (ui, state, previousPage) {
    var active = document.activeElement;
    var focusKey = active && active.getAttribute('data-key');
    if (state.page === 'games' && previousPage !== 'games' && ui.config) focusKey = 'game:' + ui.config.game;
    if (state.page === 'config' && previousPage !== 'config' && ui.config)
      focusKey = 'level:' + ui.config.level;
    if (state.page === 'go-size' && previousPage !== 'go-size' && ui.config) {
      var selected = ui.catalog.find(function (entry) { return entry.spec.id === 'go'; });
      focusKey = 'profile:' + selected.profiles.findIndex(function (p) { return p.profile === ui.config.profile.profile; });
    }
    if (state.page === 'side' && previousPage !== 'side' && ui.config) focusKey = 'side:' + ui.config.humanSide;
    return focusKey;
  };
  // 挂载页面静态骨架；同配置棋钟的后续状态由 updateClock 和独立弹层更新。
  View.prototype.mount = function (ui, state, mock, modal) {
    var content = state.page === 'clock' ? this.clock(state) : this.setup(ui, state);
    var home = state.page === 'games';
    var go = ui.config && (state.page === 'go-size' || state.page === 'config');
    this.element.classList.toggle('is-go-screen', !!go);
    var minimal = go || home || state.page === 'side' || state.page === 'clock';
    this.element.classList.toggle('is-clock-screen', state.page === 'clock');
    this.element.classList.toggle('is-side-screen', state.page === 'side');
    var chrome = minimal ? '' : '<header><div class="brand"><span class="brand-mark">棋</span><span>对弈游戏</span></div>'
      + '<div class="connection ' + (mock ? 'mock' : '') + '">' + escape(ui.connection) + '</div>'
      + button('home', '⌂ 返回桌面', {className: 'quiet'}) + '</header>';
    this.parkAssets();
    this.element.innerHTML = chrome
      + ((!minimal || go) && ui.navigationNote ? '<div class="navigation-note" role="status">' + escape(ui.navigationNote) + '</div>' : '')
      + '<div class="content"' + (modal ? ' aria-hidden="true"' : '') + '>' + content + '</div>'
      + (minimal ? '' : '<footer><span>方向键 选择 · OK 确定 · 落子确定 提交走法</span><span>Back 返回 / 对局菜单 · Home 桌面</span></footer>')
      + modal;
    this.hydrateAssets();
  };
  // 输入仅为当前回合；更新身份区域的高亮与无障碍状态，不重新生成布局或资源。
  View.prototype.updateClock = function (state) {
    var self = this;
    ['robot', 'human'].forEach(function (role) {
      var panel = self.element.querySelector('.player.' + role);
      var current = state.turn === role && !state.result;
      panel.classList.toggle('current', current);
      if (current) panel.setAttribute('aria-current', 'true');
      else panel.removeAttribute('aria-current');
    });
  };
  View.prototype.setup = function (ui, s) {
    if (s.page === 'games') return this.games(ui);
    var selected = ui.catalog.find(function (item) { return item.spec.id === ui.config.game; });
    if (!selected) return '';
    if (s.page === 'side') return this.sides(ui, selected);
    if (s.page === 'go-size') return this.goBoards(ui, selected);
    if (s.page === 'config') return this.goLevels(ui, selected);
    return '';
  };
  // 双棋子是执方页唯一入口；图集按棋种行、执方列取图，名称仅作无障碍标识。
  View.prototype.sides = function (ui, selected) {
    var row = {xiangqi: 0, go: 1, gomoku: 1, chess: 2, draughts: 3}[selected.spec.id];
    var html = '<section class="side-screen"><h1>' + escape(selected.spec.name)
      + '·选择执方</h1><div class="side-options" aria-label="选择你的执方">';
    selected.spec.sides.forEach(function (side) {
      var column = selected.spec.id === 'xiangqi' ? (side === 'red' ? 0 : 1) : (side === 'black' ? 0 : 1);
      html += button('side:' + side, '<span class="side-piece-window">'
        + imageSlot('pieces', 'side-piece-art', 'left:' + (-column * 100) + '%;top:' + (-row * 100) + '%') + '</span>',
        {className: 'side-choice', ariaLabel: '我执' + C.sideNames[side] + (side === selected.spec.first ? '，先行' : '，后行'),
          selected: ui.config.humanSide === side, disabled: ui.loading});
    });
    return html + '</div><p class="side-key-hint">← → 选择执方　OK 确认选择　Back 返回棋力选择</p></section>';
  };
  // 路数只展示设备支持的规格；图片在启动时预载，确认后才进入棋力页。
  View.prototype.goBoards = function (ui, selected) {
    var html = '<section class="go-screen go-board-screen"><h1>选择棋盘路数</h1><div class="go-board-cards">';
    selected.profiles.forEach(function (p, i) {
      html += button('profile:' + i, imageSlot('go-board-' + p.cols, 'go-board-art')
        + '<span class="go-board-label">' + p.cols + '<small>路</small></span>',
        {className: 'go-board-card', ariaLabel: p.cols + '路围棋', selected: p.profile === ui.config.profile.profile});
    });
    return html + '</div><p class="go-key-hint">← → 选择路数　OK 选择棋力　Back 返回</p></section>';
  };
  // 各页共用已解码的底图资源；按实际等级数扩充节点，不增加不同图片请求。
  View.prototype.ensureGoScenes = function (count) {
    var nodes = this.assetNodes['go-gates'];
    while (nodes.length < count) {
      var node = nodes[0].cloneNode(false);
      nodes.push(node);
      this.assetCache.appendChild(node);
    }
  };
  View.prototype.goLevels = function (ui, selected) {
    var levels = selected.levels.slice().sort(function (a, b) { return a - b; });
    var perPage = 3;
    this.ensureGoScenes(Math.ceil(levels.length / perPage));
    var title = selected.spec.id === 'go' ? ui.config.profile.cols + '路围棋' : selected.spec.name;
    var html = '<section class="go-screen go-level-screen"><h1>' + escape(title)
      + ' · 选择棋力</h1><div class="go-level-viewport"><div class="go-level-track">';
    for (var start = 0; start < levels.length; start += perPage) {
      var pageLevels = levels.slice(start, start + perPage);
      html += '<div class="go-level-scene' + (pageLevels.length === 1 ? ' go-scene-single' : pageLevels.length === 2 ? ' go-scene-two' : '') + '" data-go-page="' + (start / perPage) + '">'
        + (pageLevels.length === 1 ? '' : imageSlot(pageLevels.length === 2 ? 'go-gates-two' : 'go-gates', 'go-gate-art'));
      pageLevels.forEach(function (level, i) {
        var description = C.levelDescription(selected.spec.id, level);
        html += button('level:' + level, (pageLevels.length === 1 ? '<span class="single-gate-picture">'
          + imageSlot('go-gates', 'single-gate-art') + '</span>' : '') + '<span class="go-gate-number">'
          + level + '级</span><span class="go-gate-description">' + escape(description || '等级 ' + level) + '</span>', {className: 'go-level-step go-gate-' + i,
          ariaLabel: '棋力等级 ' + level + ' · ' + description, selected: ui.config.level === level});
      });
      html += '</div>';
    }
    return html + '</div></div><div class="go-page-indicator" aria-live="polite"></div>'
      + '<p class="go-key-hint">← → 选择棋力 / 翻页　OK 选择执方　Back 返回'
      + (selected.spec.id === 'go' ? '路数' : '棋种') + '</p></section>';
  };
  // 每页最多三档；单档尾页只聚焦唯一门楼，不保留空等级。
  View.prototype.showGoLevel = function (buttonNode) {
    var scene = buttonNode.closest('.go-level-scene');
    if (!scene) return;
    var page = Number(scene.getAttribute('data-go-page'));
    var scenes = Array.prototype.slice.call(this.element.querySelectorAll('.go-level-scene'));
    this.element.querySelector('.go-level-track').style.transform = 'translateX(-' + (page * 100) + '%)';
    scenes.forEach(function (node, index) {
      node.setAttribute('aria-hidden', index === page ? 'false' : 'true');
      Array.prototype.forEach.call(node.querySelectorAll('button'), function (b) { b.tabIndex = index === page ? 0 : -1; });
    });
    this.element.querySelector('.go-page-indicator').textContent = '第 ' + (page + 1) + ' / ' + scenes.length + ' 页';
  };
  View.prototype.goKey = function (key, buttons) {
    var board = this.element.querySelector('.go-board-cards');
    var track = this.element.querySelector('.go-level-track');
    if (!board && !track) return false;
    if (key !== 'ArrowLeft' && key !== 'ArrowRight') return true;
    var choices = buttons.filter(function (b) { return b.classList.contains(board ? 'go-board-card' : 'go-level-step'); });
    var index = choices.indexOf(document.activeElement);
    var next = choices[Math.max(0, Math.min(choices.length - 1, index + (key === 'ArrowRight' ? 1 : -1)))];
    if (next) { if (track) this.showGoLevel(next); next.focus({preventScroll: true}); }
    return true;
  };
  // 首页只显示标题和五个圆环；异常在选择后单独说明，不常驻提示文字。
  View.prototype.games = function (ui) {
    var html = '<section class="games-home" aria-label="棋类选择"><h1>对弈游戏·选择棋种</h1>'
      + '<div class="ring-shell"><div class="ring-stage">'
      + imageSlot('rings', 'ring-art');
    C.games.forEach(function (game) {
      var entry = ui.catalog.find(function (item) { return item.spec.id === game.id; });
      html += button('game:' + game.id, '',
        {className: 'ring-choice ring-' + game.id, ariaLabel: game.name, unavailable: !!entry && !entry.available});
    });
    return html + '</div></div></section>';
  };
  View.prototype.summary = function (config) {
    return C.spec(config.game).name + ' · ' + config.profile.cols + '×' + config.profile.rows
      + ' · 等级 ' + config.level + ' · 你执' + C.sideNames[config.humanSide];
  };
  // 常规棋钟仅保留双方身份、执方棋子和大号用时；准备及操作信息在弹层中展示。
  View.prototype.clock = function (s) {
    var config = s.config;
    var row = {xiangqi: 0, go: 1, gomoku: 1, chess: 2, draughts: 3}[config.game];
    var centers = {xiangqi:[20,31.5],go:[49.5,31.5],gomoku:[79.2,31.5],chess:[35.5,70.5],draughts:[63.4,70.5]};
    var center = centers[config.game];
    var html = '<div class="clock-layout"><div class="clock-titlebar" role="banner"><span class="clock-game-icon" role="img" aria-label="'
      + escape(C.spec(config.game).name) + '">' + imageSlot('rings', '', 'left:'
      + (50 - center[0] / .29) + '%;top:' + (50 - center[1] / .58) + '%') + '</span>'
      + '<span class="clock-level">棋力 ' + config.level + ' 级 · ' + escape(C.levelDescription(config.game, config.level))
      + '</span></div><div class="players">' + imageSlot('clock-panels', 'clock-panels-art');
    ['robot', 'human'].forEach(function (role) {
      var side = role === 'human' ? config.humanSide : C.other(config.game, config.humanSide);
      var column = config.game === 'xiangqi' ? (side === 'red' ? 0 : 1) : (side === 'black' ? 0 : 1);
      var current = s.turn === role && !s.result;
      html += '<section class="player ' + role + (current ? ' current' : '') + '" aria-label="'
        + (role === 'robot' ? 'SenseRobot' : '棋界大佬') + '，' + escape(C.sideNames[side]) + '"'
        + (current ? ' aria-current="true"' : '') + '><div class="player-top"><span class="clock-piece" aria-hidden="true">'
        + '<span class="side-piece-window">' + imageSlot('clock-pieces', 'side-piece-art', 'left:'
        + (-column * 100) + '%;top:' + (-row * 100) + '%') + '</span></span><h2>'
        + (role === 'robot' ? 'SenseRobot' : '棋界大佬') + '</h2></div>'
        + '<div class="time" id="time-' + role + '">00:00:00</div></section>';
    });
    return html + '<svg class="clock-versus" viewBox="0 0 80 140" role="img" aria-label="对战">'
      + '<path d="M47 5 L8 77 L34 77 L23 135 L73 56 L46 56 L61 5 Z" fill="#ffcf43" stroke="#fff1b2" stroke-width="4" stroke-linejoin="round"/>'
      + '<path d="M47 5 L8 77 L34 77 L23 135 L73 56 L46 56 L61 5 Z" fill="none" stroke="#b9660b" stroke-width="1"/></svg></div></div>';
  };
  // 技术异常不能被极简棋钟隐藏；仅在需要用户处理时呈现操作弹层。
  View.prototype.clockIssue = function (s) {
    if (!s.error && ['job_paused','confirm_paused'].indexOf(s.phase) < 0) return '';
    var titles = {new_record:'记录初始化失败',prepare_arm:'机械臂准备失败',check_board:'棋盘类型检查失败',locate_board:'棋盘定位失败',
      arrange_board:'摆棋失败',wait_prepare:'摆棋失败',init_engine:'开局失败',restore_board:'恢复棋局失败',wait_restore:'恢复棋局失败',wait_undo:'悔棋恢复失败',undo_verify:'悔棋复核失败',robot_execute:'机器人行棋失败'};
    var title = titles[s.phase] || (s.phase === 'job_paused' ? '摆棋需要处理' : '对局已暂停');
    var detail = s.error ? (s.error.code === 'EMPTY_PICK_RETRY_REQUIRED' ? s.error.message : s.error.code + ' · ' + s.error.message) : s.phase === 'job_paused' ? this.jobMessage(s.job) : s.message;
    var retry = !s.busy && (!s.error || s.error.retry);
    return '<h2>' + escape(title) + '</h2><p role="alert">' + escape(detail) + '</p>'
      + (!retry && s.error ? '<p>当前结果或资源状态尚未确认，不能重复动作；请退出并检查设备。</p>' : '')
      + '<div class="dialog-actions">' + button('retry', '重试', {className:'primary', disabled:!retry})
      + button('exit', '退出', {disabled:s.busy}) + '</div>';
  };
  View.prototype.jobMessage = function (job) { return C.jobMessage(job); };
  View.prototype.modal = function (ui, s, mock) {
    this.isMock = !!mock;
    var body = '';
    if (ui.exitPending) body = '<h2>正在退出对局</h2><p>正在结束当前任务，请稍候。</p>';
    else if (s.page === 'games' && ui.homeError) {
      body = '<h2>暂时无法开始对局</h2><p role="alert">' + escape(ui.homeError) + '</p>'
        + (ui.failed ? button('reload', '重新连接', {className: 'quiet'}) : '')
        + (ui.failed && ui.allowMock ? button('mock', '浏览器演示', {className: 'quiet'}) : '')
        + button('dismiss-home-error', '返回选择', {className: 'primary'});
    } else if (s.page === 'clock' && !s.error && s.result && ['finish_record','result'].indexOf(s.phase) >= 0) {
      var names = {win: '你赢了', loss: '机器人获胜', draw: '和棋', unknown: '本局结束'};
      body = '<p class="eyebrow">对局结果' + (mock ? ' · Mock 演示' : '') + '</p><h2>'
        + escape(s.result.reason === '人类认输' ? '您已认输' : names[s.result.outcome] || '本局结束') + '</h2><p>' + escape(s.result.reason) + ' · 共 ' + s.ply + ' 步</p>'
        + '<p id="result-times"></p><div class="dialog-actions">' + button('again', '再来一局', {className: 'primary',disabled:s.busy || s.phase !== 'result'}) + button('exit-result', '退出对弈', {className: 'quiet',disabled:s.busy || s.phase !== 'result'}) + '</div>';
    } else if (s.dialog === 'move-feedback' && s.moveFeedback) {
      body = '<h2>落子未确认</h2><p role="alert">' + escape(s.moveFeedback.message)
        + '</p>' + button('dismiss-move-feedback', '返回棋钟', {className:'primary'});
    } else if (s.dialog === 'board') body = this.board(s, mock);
    else if (s.page === 'clock' && ['wait_undo','undo_verify'].indexOf(s.phase) >= 0) {
      body = '<h2>' + (s.phase === 'undo_verify' ? '正在复核悔棋结果' : '正在恢复棋盘')
        + '</h2><p role="status">' + escape(s.message || '请稍候') + '</p>';
    }
    else if (s.dialog === 'analysis') {
      body = this.analysis(s.analysis);
      if (s.analysis.kind === 'score' && !s.analysis.error) {
        body += '<div class="dialog-actions">' + button('score-confirm','确认',{className:'primary',disabled:s.busy || !!s.error})
          + button('score-cancel','取消') + '</div>';
      } else body += button('score-cancel', '返回棋钟', {className:'primary'});
    } else if (s.menu) body = this.menu(s, ui);
    else if (s.page === 'clock') body = this.clockIssue(s);
    if (!body) return '';
    return '<div class="overlay' + (s.menu && !s.dialog && !ui.exitPending ? ' menu-screen' : '') + '"><section class="dialog" role="dialog" aria-modal="true" aria-label="对局操作">' + body + '</section></div>';
  };
  View.prototype.analysis = function (analysis) {
    var score = analysis.kind === 'score';
    var html = '<h2>' + (score ? '围棋数子' : '形势分析') + '</h2><p>'
      + (score ? '中国规则，白贴 7.5 目。确认则按本次数子结果结束对弈，取消则继续。' : '仅分析当前局面，不包含完整历史劫约束，不替代正式走法。') + '</p>';
    if (analysis.error) return html + '<p role="alert">' + escape(analysis.error) + '</p>';
    var value = analysis.value;
    if (score) {
      return html + '<div class="analysis-values"><p>黑方面积：' + escape(value.blackArea)
        + '</p><p>白方面积：' + escape(value.whiteArea) + '</p><p>计分值：'
        + escape(analysis.decision.difference) + '</p><p>' + escape(analysis.decision.text) + '</p></div>';
    }
    var suggestion = value.suggestion || {};
    var label = suggestion.message || suggestion.notation;
    if (!label && Array.isArray(suggestion.steps)) label = suggestion.steps.map(function (p) {
      return '第 ' + (p.x + 1) + ' 列、第 ' + (p.y + 1) + ' 行';
    }).join(' → ');
    return html + '<div class="analysis-values"><p>' + escape(label || '引擎已完成当前局面的分析') + '</p></div>';
  };
  View.prototype.tab = function (reverse) {
    var scope = this.element.querySelector('.dialog');
    if (!scope) return false;
    var buttons = Array.prototype.slice.call(scope.querySelectorAll('button:not([disabled])'));
    var index = buttons.indexOf(document.activeElement);
    if (buttons.length) buttons[(index + (reverse ? -1 : 1) + buttons.length) % buttons.length].focus();
    return true;
  };
  View.prototype.menu = function (s, ui) {
    var stable = !s.busy && !s.error && !ui.device.jobId && !!ui.device.engineId;
    var html = '<h2>对局菜单</h2><div class="menu-list">'
      + button('undo', '悔棋', {disabled:!stable || s.phase !== 'human' || s.ply < 1})
      + button('resign', '认输', {disabled:!stable})
      + button('exit', '退出', {className:'danger',disabled:s.busy})
      + button('restore-board', '恢复棋局', {disabled:!stable || s.phase!=='human'});
    if (s.config.game === 'go') html += button('score', '数子', {disabled:!stable || !ui.device.has('game.score') || ['human','robot_plan'].indexOf(s.phase)<0})
      + button('analyze', '形势分析', {disabled:!stable || !ui.device.has('game.analyze') || ['human','robot_plan'].indexOf(s.phase)<0})
      + button('pass', '停一手', {disabled:!stable || s.phase!=='human'});
    return html + button('board', '查看棋盘' + (this.isMock ? ' / 模拟落子' : ''), {disabled:!s.position}) + '</div>';
  };
  View.prototype.board = function (s, mock) {
    var c = s.config;
    var value = mock && mock.board || s.position.value;
    var cells = C.board(value, c.profile.rows, c.profile.cols, c.game);
    var editable = mock && s.phase === 'human' && !s.error && !s.busy;
    var glyphs = {r: '車', n: '馬', b: '象', a: '士', k: '将', c: '炮', p: '卒', R: '俥', N: '傌', B: '相', A: '仕', K: '帥', C: '砲', P: '兵'};
    var html = '<h2>' + (mock ? 'Mock 模拟棋盘' : '最近确认的棋盘') + '</h2><p>'
      + (mock ? '仅演示事务，不校验真实规则。黑白子点击放子；其他棋类先选棋子，再选目标格。' : '此图仅供参考，实际走棋请在真实棋盘完成。')
      + '</p><div class="board-grid" style="grid-template-columns:repeat(' + c.profile.cols + ',1fr)">';
    cells.forEach(function (row, y) {
      // 仅反转展示列序；保留原始格点用于 Mock 编辑，不翻转字形或业务局面。
      row.slice().reverse().forEach(function (piece, displayX) {
        var x = c.profile.cols - 1 - displayX;
        var stone = c.game === 'go' || c.game === 'gomoku';
        var side = stone ? piece === 'b' ? 'black' : 'white' : piece === piece.toUpperCase() ? 'white' : 'black';
        var label = piece ? stone || c.game === 'draughts' ? '●' : c.game === 'xiangqi' ? glyphs[piece] || piece : piece : '·';
        var selected = mock && mock.selected && mock.selected.x === x && mock.selected.y === y;
        var inner = '<span class="piece ' + (piece ? side : 'empty') + '">' + escape(label) + '</span>';
        if (editable) html += button('cell:' + x + ':' + y, inner,
          {className: 'cell' + (selected ? ' selected' : '')});
        else html += '<span class="cell">' + inner + '</span>';
      });
    });
    return html + '</div><div class="dialog-actions">' + button('board-close', '返回棋钟', {className: 'quiet'})
      + (editable ? button('mock-confirm', '落子确定', {className: 'primary'}) : '') + '</div>';
  };
  View.prototype.tick = function (s) {
    if (!this.clockSource) return;
    var snapshot = this.clockSource.snapshot();
    ['robot', 'human'].forEach(function (role) {
      var el = document.getElementById('time-' + role);
      var text = C.time(snapshot[role]);
      if (el && el.textContent !== text) el.textContent = text;
    });
    var result = document.getElementById('result-times');
    var summary = '机器人 ' + C.time(snapshot.robot) + ' · 玩家 ' + C.time(snapshot.human);
    if (result && result.textContent !== summary) result.textContent = summary;
  };
  View.prototype.scope = function () { return this.element.querySelector('.dialog') || this.element; };
  View.prototype.key = function (key) {
    var scope = this.scope();
    var buttons = Array.prototype.slice.call(scope.querySelectorAll('button:not([disabled])'));
    if (key === 'Enter') {
      if (buttons.indexOf(document.activeElement) >= 0) document.activeElement.click();
      return;
    }
    if (key.indexOf('Arrow') !== 0 || !buttons.length) return;
    if (scope.querySelector('.menu-list')) {
      if (key === 'ArrowUp' || key === 'ArrowDown') {
        var index = buttons.indexOf(document.activeElement);
        var target = Math.max(0,Math.min(buttons.length-1,index+(key==='ArrowUp'?-1:1)));
        buttons[target].focus();
      }
      return;
    }
    if (this.goKey(key, buttons)) return;
    var active = document.activeElement;
    if (buttons.indexOf(active) < 0) { buttons[0].focus(); return; }
    var origin = active.getBoundingClientRect();
    var vertical = key === 'ArrowUp' || key === 'ArrowDown';
    var sign = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1;
    var best = null;
    var distance = Infinity;
    buttons.forEach(function (el) {
      if (el === active) return;
      var r = el.getBoundingClientRect();
      var dx = r.left + r.width / 2 - origin.left - origin.width / 2;
      var dy = r.top + r.height / 2 - origin.top - origin.height / 2;
      var forward = (vertical ? dy : dx) * sign;
      var lateral = Math.abs(vertical ? dx : dy);
      if (forward > 4 && forward + lateral * 3 < distance) { best = el; distance = forward + lateral * 3; }
    });
    if (best) best.focus();
  };
  root.ChessView = View;
}(window));
