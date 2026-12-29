/*!
 * sample.data.js — 裂解装置取样计划（夜班用）
 *
 * 来源：用户提供的《取样计划.xlsx》（Sheet1）。这里把它整理成可查询的数据：
 *   1) 按周几的夜班取样清单（周一～周天）
 *   2) AP30004 每天取一组，组号 = 周一 1、周二 2、…、周天 7
 *   3) AP0X015(x=1～8)、AP09005、AP27003：两天一次 —— 10 天轮转里的
 *      **第二个夜班**（轮转第 7 天）取
 *   4) 标注「每月第一周」的项，只在当月 1～7 号取
 *
 * 取样计划属于「夜班」：日期就是夜班当天（02:55-10:25 整段都在当天）。
 * 本文件只管数据/口径，不碰 DOM；Node 里可以直接 require 做测试。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Shift = root.Shift || {};
  root.Shift.Sample = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /** 0 = 周日（和 Date.getUTCDay 一致），页面展示用中文 */
  var WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  /** 按周几的夜班取样清单（原表照抄，顺序保持原样） */
  var ROWS = {
    '周一': ['AP27003B', 'AP27005', 'AP28006', 'AP25004', 'AP30001', 'AP30003', 'AP83004'],
    '周二': [
      'AP25002', 'AP25006',
      { code: 'AP25507', firstWeek: true },
      'AP30010',
      { code: 'AP0X005', from: 1, to: 8 },
      'AP09003'
    ],
    '周三': [
      'AP24004', 'AP25504', 'AP28008', 'AP28009',
      { code: 'AP0X015', from: 1, to: 8 },
      'AP09005', 'AP83004'
    ],
    '周四': [],
    '周五': [
      'AP28004', 'AP28005',
      { code: 'AP0X005', from: 1, to: 8 },
      'AP09003', 'AP83004'
    ],
    '周六': [],
    '周日': [
      { code: 'AP84001', firstWeek: true },
      { code: 'AP84002', firstWeek: true }
    ]
  };

  /** 每天一组，组号 = 周一 1 … 周天 7 */
  var DAILY = { code: 'AP30004', note: '周一至周天分别取1-7组', example: 'AP30004（1）' };

  /** 两天一次，即第二个夜班（轮转第 7 天）取 */
  var EVERY_OTHER_NIGHT = [
    { code: 'AP0X015', from: 1, to: 8 },
    'AP09005',
    'AP27003'
  ];

  /** 原表备注（页面「整周计划」里原样展示） */
  var REMARKS = [
    'AP30004（周一至周天分别取1-7组） 示例：AP30004（1）',
    'AP0X015(x=1～8)、AP09005、AP27003 两天一次，即第二个夜班均需要取'
  ];

  function parts(dateStr) {
    var p = String(dateStr).split('-');
    return { y: +p[0], m: +p[1], d: +p[2] };
  }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function weekdayLabel(dateStr) {
    var p = parts(dateStr);
    return WEEK[new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay()];
  }
  /** 周一 = 1 … 周日 = 7 */
  function weekdayNo(dateStr) {
    var p = parts(dateStr);
    var w = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
    return w === 0 ? 7 : w;
  }
  function dayOfMonth(dateStr) { return parts(dateStr).d; }

  function norm(spec) {
    if (typeof spec === 'string') {
      return { code: spec, from: null, to: null, firstWeek: false };
    }
    return {
      code: spec.code,
      from: spec.from == null ? null : spec.from,
      to: spec.to == null ? null : spec.to,
      firstWeek: !!spec.firstWeek
    };
  }
  function isRange(it) { return it.from != null && it.to != null; }

  /** 把一项展开成"实际要取的样"标签，例如 AP0X005(1)…AP0X005(8) */
  function labelsOf(item) {
    if (!isRange(item)) return [item.code];
    var out = [];
    for (var x = item.from; x <= item.to; x++) out.push(item.code + '(' + x + ')');
    return out;
  }
  function countOf(item) {
    return isRange(item) ? (item.to - item.from + 1) : 1;
  }
  function sourceText(spec) {
    var it = norm(spec);
    var s = it.code;
    if (isRange(it)) s += '(x=' + it.from + '～' + it.to + ')';
    if (it.firstWeek) s += '（每月第一周）';
    return s;
  }

  var EVERY_OTHER_CODES = (function () {
    var o = {};
    EVERY_OTHER_NIGHT.forEach(function (x) { o[norm(x).code] = true; });
    return o;
  }());

  function addTag(tags, t) {
    if (tags.indexOf(t) < 0) tags.push(t);
  }

  /**
   * 某一天夜班要取什么。
   *
   * @param {string} dateStr 'YYYY-MM-DD'（夜班当天）
   * @param {number} cycleDay 该班组在这一天的轮转第几天（1..10，数据层 dayIndexOf）
   * @returns {{
   *   weekday: string, firstWeek: boolean, cycleDay: number,
   *   isSecondNight: boolean, groups: Array<{code, from, to, tags, labels, count}>,
   *   total: number
   * }}
   */
  function planForNight(dateStr, cycleDay) {
    var wd = weekdayLabel(dateStr);
    var firstWeek = dayOfMonth(dateStr) <= 7;
    var isSecondNight = Number(cycleDay) === 7;
    var map = {};
    var skippedEveryOther = [];

    function add(spec, tag) {
      var it = norm(spec);
      var cur = map[it.code];
      if (!cur) {
        cur = map[it.code] = {
          code: it.code,
          from: it.from,
          to: it.to,
          firstWeek: it.firstWeek,
          tags: []
        };
      } else {
        // 同一取样点在不同规则里重复出现（例如 AP0X015 既在周三周计划里，
        // 又在「两天一次」里）：范围取并集，标签都留着，实际只列一行。
        if (isRange(it)) {
          if (cur.from == null) { cur.from = it.from; cur.to = it.to; }
          else {
            cur.from = Math.min(cur.from, it.from);
            cur.to = Math.max(cur.to, it.to);
          }
        }
        if (!it.firstWeek) cur.firstWeek = false;
      }
      if (tag) addTag(cur.tags, tag);
      if (it.firstWeek) addTag(cur.tags, '每月第一周');
    }

    (ROWS[wd] || []).forEach(function (spec) {
      var it = norm(spec);
      // 标注「每月第一周」的，只有当月 1～7 号才取
      if (it.firstWeek && !firstWeek) return;
      // 备注里点名的「两天一次」项，按备注走：只在第二个夜班取。
      // 它们虽然也出现在周几的原始清单里（周三/周五/周一），但频率以备注为准；
      // 第一个夜班先不列，免得同一个样被多取一次。
      if (EVERY_OTHER_CODES[it.code] && !isSecondNight) {
        skippedEveryOther.push(sourceText(spec));
        return;
      }
      add(spec, '周计划');
    });

    // 每天一组 AP30004，组号按周几
    add({ code: DAILY.code }, '每天');
    map[DAILY.code].groupNo = weekdayNo(dateStr);

    // 第二个夜班：加上「两天一次」的三项
    if (isSecondNight) {
      EVERY_OTHER_NIGHT.forEach(function (spec) { add(spec, '两天一次'); });
    }
    // 这几项不管从哪条规则来，都提示它是两天一次
    Object.keys(map).forEach(function (code) {
      if (EVERY_OTHER_CODES[code]) addTag(map[code].tags, '两天一次');
    });

    var groups = Object.keys(map).map(function (code) {
      var g = map[code];
      var item = { code: g.code, from: g.from, to: g.to };
      var labels = labelsOf(item);
      // AP30004 每天取一组，组号按周几：周一 AP30004(1) … 周日 AP30004(7)
      if (g.code === DAILY.code && g.groupNo != null) labels = [g.code + '(' + g.groupNo + ')'];
      return {
        code: g.code,
        from: g.from,
        to: g.to,
        groupNo: g.groupNo == null ? null : g.groupNo,
        tags: g.tags,
        labels: labels,
        count: countOf(item)
      };
    });

    var total = 0;
    groups.forEach(function (g) { total += g.count; });

    return {
      weekday: wd,
      firstWeek: firstWeek,
      cycleDay: Number(cycleDay),
      isSecondNight: isSecondNight,
      groups: groups,
      total: total,
      // 本班是第 1 个夜班时，周计划里那些「两天一次」项被跳过了（提示用）
      skippedEveryOther: skippedEveryOther
    };
  }

  /** 整周参考表（原表结构，用于页面下方的「整周计划」） */
  function weekRows() {
    return ['周一', '周二', '周三', '周四', '周五', '周六', '周日'].map(function (wd) {
      var list = (ROWS[wd] || []).map(sourceText);
      return { weekday: wd, items: list, text: list.length ? list.join('、') : '—' };
    });
  }

  /** 所有与日期无关的固定说明 */
  function meta() {
    return {
      title: '裂解装置取样计划',
      daily: DAILY,
      everyOtherNight: EVERY_OTHER_NIGHT.map(sourceText),
      everyOtherNote: '两天一次，即第二个夜班均需要取',
      firstWeekNote: '标注「每月第一周」的项目只在当月 1～7 号取',
      remarks: REMARKS.slice()
    };
  }

  return {
    WEEK: WEEK,
    ROWS: ROWS,
    DAILY: DAILY,
    EVERY_OTHER_NIGHT: EVERY_OTHER_NIGHT,
    REMARKS: REMARKS,
    weekdayLabel: weekdayLabel,
    weekdayNo: weekdayNo,
    dayOfMonth: dayOfMonth,
    planForNight: planForNight,
    weekRows: weekRows,
    meta: meta,
    labelsOf: labelsOf,
    sourceText: sourceText,
    norm: norm
  };
}));
