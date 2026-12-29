/*!
 * view.sample.js — 「夜班取样」这一页
 *
 * 单独的页面（不挤在倒班日历那一屏里），入口是顶栏右侧的「取样」。
 *
 * 这一页回答两件事：
 *   1. 当前选中的班组，下一次（或当前）夜班是哪一天；
 *   2. 那个夜班要取哪些样（按周几 + 每天一组 AP30004 + 两天一次的项）。
 *
 * 所有的取样口径都在 sample.data.js 里，这里只负责排布与导航。
 */
(function (root, factory) {
  root.Shift = root.Shift || {};
  root.Shift.Views = root.Shift.Views || {};
  root.Shift.Views.sample = factory(root.Shift, root.Shift.UI, root.Shift.Sample);
}(typeof globalThis !== 'undefined' ? globalThis : this, function (S, U, Sample) {
  'use strict';

  var NIGHT = '夜';
  var NIGHT_HOURS = (S.SHIFT_HOURS && S.SHIFT_HOURS[NIGHT]) || '02:55-10:25';

  function isNight(dateStr, team) {
    return dateStr && team != null && S.shiftOf(dateStr, team) === NIGHT;
  }

  /** 从这个日期往后（含当天）找第一个夜班；10 天一轮，最多找 10 天 */
  function firstNightOnOrAfter(team, dateStr) {
    for (var i = 0; i <= 10; i++) {
      var d = S.addDays(dateStr, i);
      if (isNight(d, team)) return d;
    }
    return dateStr;
  }

  function prevNight(team, dateStr) {
    for (var i = 1; i <= 10; i++) {
      var d = S.addDays(dateStr, -i);
      if (isNight(d, team)) return d;
    }
    return dateStr;
  }

  function nextNight(team, dateStr) {
    for (var i = 1; i <= 10; i++) {
      var d = S.addDays(dateStr, i);
      if (isNight(d, team)) return d;
    }
    return dateStr;
  }

  function relLabel(dateStr) {
    var off = S.daysBetween(S.todayStr(), dateStr);
    if (off === 0) return '今天';
    if (off === 1) return '明天';
    if (off === -1) return '昨天';
    return off > 0 ? off + ' 天后' : Math.abs(off) + ' 天前';
  }

  function teamSelector(myTeam) {
    var out = [];
    out.push('<div class="samp-teams-label">看哪个班组</div>');
    out.push('<div class="samp-teams">');
    for (var i = 0; i < S.TEAMS.length; i++) {
      out.push('<button type="button" class="samp-team' + (i === myTeam ? ' on' : '') + '"' +
        ' data-act="sample-team" data-team="' + i + '">' + U.esc(S.TEAMS[i]) + '</button>');
    }
    out.push('</div>');
    return '<div class="samp-teams-wrap">' + out.join('') + '</div>';
  }

  /** 一个取样点（单个或带 x=1～8 的一组） */
  function sampleItem(g) {
    var title = g.labels.length === 1 ? g.labels[0] : g.code;
    var meta = '';
    if (g.labels.length > 1) meta = 'x=' + g.from + '～' + g.to + ' · ' + g.count + ' 个';
    if (g.groupNo != null) meta = '第 ' + g.groupNo + ' 组';
    var tags = (g.tags || []).map(function (t) {
      return '<span class="samp-tag">' + U.esc(t) + '</span>';
    }).join('');
    var out = '<div class="samp-item">' +
      '<div class="samp-ihead"><b class="samp-code">' + U.esc(title) + '</b>' +
      (meta ? '<span class="samp-meta">' + U.esc(meta) + '</span>' : '') +
      '<span class="samp-tags">' + tags + '</span></div>';
    if (g.labels.length > 1) {
      out += '<div class="samp-chips">' + g.labels.map(function (x) {
        return '<span class="samp-chip">' + U.esc(x) + '</span>';
      }).join('') + '</div>';
    }
    out += '</div>';
    return out;
  }

  function samplesCard(nightDate, team, plan) {
    var out = [];
    out.push('<div class="card samp-card">');
    out.push('<div class="card-h"><h2>这个夜班要取</h2>' +
      '<span class="hint">' + plan.total + ' 个样</span></div>');
    out.push('<div class="samp-list">' + plan.groups.map(sampleItem).join('') + '</div>');

    // 规则说明：第几个夜班决定「两天一次」的项
    if (plan.isSecondNight) {
      out.push('<div class="note ok samp-note"><b>本班是第 2 个夜班</b>：两天一次的项目' +
        '（' + U.esc(Sample.meta().everyOtherNight.join('、')) + '）已经在上面算进去了。</div>');
    } else {
      var nxt = nextNight(team, nightDate);
      var skipped = (plan.skippedEveryOther || []).length
        ? '（本周几原始清单里也列了 ' + U.esc(plan.skippedEveryOther.join('、')) + '，按备注挪到第 2 个夜班）'
        : '';
      out.push('<div class="note info samp-note"><b>本班是第 1 个夜班</b>。两天一次的项目' +
        '（' + U.esc(Sample.meta().everyOtherNight.join('、')) + '）在下一个夜班 ' +
        U.esc(S.mdLabel(nxt) + ' ' + S.weekday(nxt)) + ' 取' + skipped + '。</div>');
    }
    out.push('</div>');
    return out.join('');
  }

  function referenceCard() {
    var rows = Sample.weekRows();
    var meta = Sample.meta();
    var body = rows.map(function (r) {
      return '<tr><th>' + U.esc(r.weekday) + '</th><td>' + U.esc(r.text) + '</td></tr>';
    }).join('');
    return '<details class="card samp-ref">' +
      '<summary class="card-h"><h2>整周计划（参考）</h2><span class="hint">点开</span></summary>' +
      '<div class="tbl-wrap"><table class="tbl tight samp-table"><tbody>' + body + '</tbody></table></div>' +
      '<div class="samp-remark"><b>备注</b><ul>' +
      meta.remarks.map(function (x) { return '<li>' + U.esc(x) + '</li>'; }).join('') +
      '<li>' + U.esc(meta.firstWeekNote) + '</li>' +
      '</ul></div>' +
      '</details>';
  }

  function render(ctx) {
    var team = ctx.myTeam;
    var out = [];
    out.push('<div class="sample-page">');
    out.push(teamSelector(team));

    if (team == null) {
      out.push('<div class="card samp-empty">' +
        '<div class="card-h"><h2>先选一个班组</h2></div>' +
        '<div class="note info">还没有选班组。点上面的 1值班～5值班选一个（会记住），' +
        '也可以在倒班日历那一页长按自己的班组格子。</div>' +
        '</div>');
      out.push(referenceCard());
      out.push('</div>');
      return out.join('');
    }

    var nightDate = firstNightOnOrAfter(team, ctx.date);
    var autoJump = nightDate !== ctx.date;
    var plan = Sample.planForNight(nightDate, S.dayIndexOf(nightDate, team));
    var prev = prevNight(team, nightDate);
    var next = nextNight(team, nightDate);
    var teamName = S.team(team).name;

    out.push('<div class="card samp-card samp-date-card">' +
      '<div class="samp-datetop">' +
      '<div>' +
      '<div class="samp-teamline"><b>' + U.esc(teamName) + '</b>' +
      '<span class="chip night">夜班</span>' +
      '<span class="pill">' + (plan.isSecondNight ? '第 2 个夜班' : '第 1 个夜班') + '</span></div>' +
      '<div class="samp-bigdate">' + U.esc(S.mdLabel(nightDate)) + ' <span>' + U.esc(S.weekday(nightDate)) + '</span></div>' +
      '<div class="samp-time">' + U.esc(NIGHT_HOURS) + ' · <span class="muted">' + U.esc(relLabel(nightDate)) + '</span></div>' +
      '</div>' +
      '</div>' +
      '<div class="samp-nav">' +
      '<button type="button" class="btn sm" data-act="sample-night" data-night="' + prev + '">‹ 上一个夜班</button>' +
      '<button type="button" class="btn sm" data-act="today">今天</button>' +
      '<button type="button" class="btn sm" data-act="sample-night" data-night="' + next + '">下一个夜班 ›</button>' +
      '</div>' +
      (autoJump
        ? '<div class="note info samp-note">' + U.esc(S.mdLabel(ctx.date)) + ' ' + U.esc(teamName) + '不是夜班，' +
          '下面显示的是下一个夜班 ' + U.esc(S.mdLabel(nightDate) + ' ' + S.weekday(nightDate)) + '。</div>'
        : '') +
      '</div>');

    out.push(samplesCard(nightDate, team, plan));
    out.push(referenceCard());
    out.push('</div>');
    return out.join('');
  }

  function mount(el, ctx) {
    /* 事件都由 app.js 在 #view 上统一委托 */
  }

  return {
    id: 'sample', title: '夜班取样', render: render, mount: mount,
    // 给测试/其它地方用
    helper: {
      isNight: isNight,
      firstNightOnOrAfter: firstNightOnOrAfter,
      prevNight: prevNight,
      nextNight: nextNight
    }
  };
}));
