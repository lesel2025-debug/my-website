/*=================================================================
  つながる背景と、切り替わりの演出
  ・画面に固定した1枚の背景(.stage)の色を、スクロール位置から連続的に決める
  ・セクションが切り替わる瞬間に、風が集まって渦を巻き、塩の形と一緒に散らばる
  ・見出し(.section-head)を、画面に入るたびに飛び込ませる
=================================================================*/
(function () {
"use strict";

var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
var stage = document.querySelector(".stage");
var base = document.querySelector(".stage-base");
var photo = document.querySelector(".stage-photo");
var canvas = document.querySelector(".streaks");
if (!stage || !base) return;

/*各セクションの背景色。ここを変えると、色味を調整できる*/
var COLORS = {
	top: [143, 146, 148],
	about: [112, 116, 119],
	service: [58, 60, 62],
	gallery: [108, 111, 113],
	contact: [76, 79, 81]
};
var END_COLOR = [50, 47, 41];	/*ページの一番下(フッターの色)*/

var sections = Object.keys(COLORS).map(function (id) {return document.getElementById(id);}).filter(Boolean);
var heads = Array.prototype.slice.call(document.querySelectorAll(".section-head"));
var service = document.getElementById("service");

function clamp01(v) {return v < 0 ? 0 : v > 1 ? 1 : v;}
function smooth(v) {v = clamp01(v); return v * v * (3 - 2 * v);}
function rand(a, b) {return a + Math.random() * (b - a);}

/*==================== 背景の色 ====================*/
/*ページの高さの中に、色の目印を置く。目印と目印の間はなめらかに混ぜる*/
function stops() {
	var list = [];
	sections.forEach(function (el) {
		var c = COLORS[el.id], top = el.offsetTop, h = el.offsetHeight;
		list.push([top + h * 0.32, c], [top + h * 0.68, c]);
	});
	list.push([document.documentElement.scrollHeight, END_COLOR]);
	return list;
}

function colorAt(list, y) {
	if (y <= list[0][0]) return list[0][1];
	for (var i = 1; i < list.length; i++) {
		if (y <= list[i][0]) {
			var a = list[i - 1], b = list[i];
			var t = smooth((y - a[0]) / Math.max(1, b[0] - a[0]));
			return [0, 1, 2].map(function (k) {return a[1][k] + (b[1][k] - a[1][k]) * t;});
		}
	}
	return list[list.length - 1][1];
}

function rgb(c) {return "rgb(" + c.map(Math.round).join(",") + ")";}

/*==================== 風の渦 ====================*/
/*切り替わりの瞬間: 全方向から風が集まる → 真ん中で渦を巻く → 次の塩の形が現れて、全方向に散らばる*/
var T_GATHER = 0.62;		/*集まり終わるまで(秒)*/
var T_BURST = 0.84;		/*散り始め。背景の塩の形も、ここから現れる*/
var T_END = 1.85;

var ctx = canvas ? canvas.getContext("2d") : null;
var wind = [], startedAt = null, spin = 1, running = false;
var W = 0, H = 0, DPR = 1, cx = 0, cy = 0;

function resize() {
	W = window.innerWidth;
	H = window.innerHeight;
	cx = W * 0.5;
	cy = H * 0.44;		/*背景の塩の形の中心(js/salt.js)と合わせる*/
	if (!canvas) return;
	DPR = 0.6;
	canvas.width = Math.round(W * DPR);
	canvas.height = Math.round(H * DPR);
}

function easeInOut(v) {return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2;}

/*1粒が、時刻tにどこにいるか(中心からの角度と距離で決める)*/
function place(p, t) {
	var r, a, flat, alpha = p.a;
	var ta = T_GATHER + p.lag;
	var aGather = p.angle + spin * 2.1;
	if (t < ta) {
		var u = clamp01(t / ta);
		r = p.from + (p.ring - p.from) * easeInOut(u);
		a = p.angle + spin * 2.1 * u * u;
		flat = 1 - 0.3 * u;
		alpha *= Math.min(1, u * 2.4);
	} else if (t < T_BURST) {
		var s = t - ta, span = Math.max(0.01, T_BURST - ta);
		r = p.ring * (1 - 0.38 * smooth(s / span));
		a = aGather + spin * (p.speed * s + 4 * s * s);
		flat = 0.7;
	} else {
		var d = T_BURST - ta;
		var aBurst = aGather + spin * (p.speed * d + 4 * d * d);
		var v = clamp01((t - T_BURST) / (T_END - T_BURST));
		var out = 1 - Math.pow(1 - v, 3);
		r = p.ring * 0.62 + (p.to - p.ring * 0.62) * out;
		a = aBurst + spin * (p.speed + 8 * d) * (1 - Math.exp(-(t - T_BURST) * 5)) / 5 * 0.6;
		flat = 0.7 + 0.3 * out;
		alpha *= 1 - v * v;
	}
	return {x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * flat, a: alpha};
}

function spawn() {
	var count = Math.round(Math.min(120, Math.max(60, W * H / 8500)));
	var far = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy));
	var size = Math.min(W, H);
	wind = [];
	for (var i = 0; i < count; i++) {
		var ring = size * (0.05 + Math.pow(Math.random(), 0.8) * 0.3);
		wind.push({
			angle: (i / count) * Math.PI * 2 + rand(-0.2, 0.2),	/*全方向から均等に*/
			from: far * rand(0.85, 1.35),
			ring: ring,
			to: far * rand(0.75, 1.4),
			speed: rand(3.2, 4.6) * Math.sqrt(size * 0.25 / ring),	/*内側ほど速く回る*/
			lag: rand(-0.06, 0.06),
			w: Math.random() < 0.2 ? rand(7, 11) : rand(3.2, 6),	/*ボカすので太め*/
			a: rand(0.14, 0.34)	/*風の濃さ*/
		});
	}
}

/*direction: 1=下へ読み進む, -1=上へ戻る(回る向きが変わる)*/
function whoosh(direction) {
	if (reduce || !ctx) return;
	var now = performance.now() / 1000;
	/*集まっている途中で次の切り替えが来たら、渦は続けて、塩の形だけ新しい方にする*/
	if (startedAt === null || now - startedAt >= T_BURST - 0.05) {
		startedAt = now;
		spin = direction;
		spawn();
	}
	if (window.saltField && window.saltField.gather) {
		window.saltField.gather(cx, cy, startedAt + T_BURST - now, spin);
	}
	if (!running) {running = true; requestAnimationFrame(tick);}
}

function tick() {
	var t = performance.now() / 1000 - startedAt;
	ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
	ctx.clearRect(0, 0, W, H);
	if (t >= T_END) {running = false; startedAt = null; return;}

	/*中心がほのかに明るくなる*/
	var glow = smooth((t - 0.18) / 0.55) * (1 - smooth((t - T_BURST) / 0.6));
	if (glow > 0.01) {
		var R = Math.min(W, H) * 0.42;
		var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
		g.addColorStop(0, "rgba(255,255,255," + (0.15 * glow) + ")");
		g.addColorStop(1, "rgba(255,255,255,0)");
		ctx.fillStyle = g;
		ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
	}

	ctx.lineCap = "round";
	ctx.lineJoin = "round";
	ctx.strokeStyle = "#fff";
	for (var i = 0; i < wind.length; i++) {
		var p = wind[i];
		var head = place(p, t);
		if (head.a <= 0.01) continue;
		/*少し前の位置まで線を引いて、風の尾にする*/
		var mid = place(p, Math.max(0, t - 0.05));
		var tail = place(p, Math.max(0, t - 0.11));
		ctx.globalAlpha = head.a * 0.45;
		ctx.lineWidth = p.w * 0.7;
		ctx.beginPath();
		ctx.moveTo(tail.x, tail.y);
		ctx.lineTo(mid.x, mid.y);
		ctx.stroke();
		ctx.globalAlpha = head.a;
		ctx.lineWidth = p.w;
		ctx.beginPath();
		ctx.moveTo(mid.x, mid.y);
		ctx.lineTo(head.x, head.y);
		ctx.stroke();
	}
	ctx.globalAlpha = 1;
	requestAnimationFrame(tick);
}

/*==================== スクロール ====================*/
var current = null, ticking = false;

function update() {
	ticking = false;
	var y = window.scrollY, vh = window.innerHeight;
	var list = stops();

	/*画面の上・中・下の色を別々に取る事で、境目のないグラデーションになる*/
	base.style.background = "linear-gradient(172deg, " +
		rgb(colorAt(list, y + vh * 0.05)) + " 0%, " +
		rgb(colorAt(list, y + vh * 0.5)) + " 50%, " +
		rgb(colorAt(list, y + vh * 0.95)) + " 100%)";

	if (photo && service) {
		var top = service.offsetTop - y, bottom = top + service.offsetHeight;
		var cover = (Math.min(vh, bottom) - Math.max(0, top)) / vh;
		photo.style.opacity = smooth((cover - 0.08) / 0.84);
		/*写真は、少しゆっくり動かして奥行きを出す*/
		var progress = clamp01((vh - top) / (vh + service.offsetHeight));
		photo.style.transform = reduce ? "none" : "translate3d(0," + ((0.5 - progress) * vh * 0.1).toFixed(1) + "px,0)";
	}

	var probe = y + vh * 0.5, index = 0;
	sections.forEach(function (el, i) {if (probe >= el.offsetTop) index = i;});
	if (current !== null && index !== current) {
		/*渦を出さない場面: AboutからServiceに入る時、TOPへ移る時、GalleryとContactの間(行き・帰り)*/
		var from = sections[current].id, to = sections[index].id;
		var silent = to === "top" || (from === "about" && to === "service") ||
			(from === "gallery" && to === "contact") || (from === "contact" && to === "gallery") || !!quiet;
		if (!silent) whoosh(index > current ? 1 : -1);
	}
	current = index;
	if (quiet && (Math.abs(y - quiet.el.offsetTop) < 4 || performance.now() > quiet.until)) quiet = null;

	/*見出しは、画面に入ったら飛び込み、完全に出たら元に戻す(次に来た時にまた動く)*/
	heads.forEach(function (head) {
		var r = head.getBoundingClientRect();
		if (r.top < vh * 0.85 && r.bottom > 60) head.classList.add("is-in");
		else if (r.top > vh || r.bottom < 0) head.classList.remove("is-in");
	});
}

/*メニューなどで一気に移動する時、行き先がTOPなら(上からServiceへ向かう時も)、
  途中のセクションを通っても渦は出さない*/
var quiet = null;
document.addEventListener("click", function (e) {
	var link = e.target.closest ? e.target.closest("a[href^='#'], #toTop") : null;
	if (!link) return;
	var id = link.id === "toTop" ? "top" : link.getAttribute("href").slice(1);
	var el = document.getElementById(id);
	if (!el) return;
	var fromAbove = id === "service" && current !== null && sections[current].offsetTop < el.offsetTop;
	if (id !== "top" && !fromAbove) {quiet = null; return;}
	quiet = {el: el, until: performance.now() + 2500};
	if (running) startedAt = -1000;	/*出ている途中の渦は、そこで終える*/
}, true);
/*途中で自分でスクロールし始めたら、元の動きに戻す*/
["wheel", "touchstart"].forEach(function (name) {
	window.addEventListener(name, function () {quiet = null;}, {passive: true});
});

function request() {
	if (!ticking) {ticking = true; requestAnimationFrame(update);}
}

window.addEventListener("scroll", request, {passive: true});
window.addEventListener("resize", function () {resize(); request();}, {passive: true});
window.addEventListener("load", request);
if (window.ResizeObserver) new ResizeObserver(request).observe(document.body);
resize();
update();
})();
