(function () {
"use strict";

var root = document.documentElement;
var overlay = document.getElementById("opening");
if (!overlay || !root.classList.contains("has-opening")) return;
window.siofulOpeningReady = true;

var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
var svg = overlay.querySelector("svg");
var bottle = svg.querySelector(".bottle");
var shadow = svg.querySelector(".shadow");
var canvas = overlay.querySelector("canvas");
var ctx = canvas.getContext("2d");
var glow = overlay.querySelector(".glow");
var white = overlay.querySelector(".white");
var videos = Array.prototype.slice.call(document.querySelectorAll(".hero-video"));

/*瓶の絵(ロゴの元データ)の座標*/
var CX = 101.65, CY = 58.57;			/*瓶の中心*/
var STAND = 153.26;						/*まっすぐ立てた時の角度。0度がロゴと同じ傾き*/
var STAND_X = -2.4, STAND_Y = 12.7;		/*立っている時の位置のずれ(文字の真上に置く)*/
var MOUTH = {x: 88.32, y: 85.02};		/*ロゴの傾きの時の、口の位置*/
var TEXT_TOP = 150 / 235;				/*ロゴ全体の高さのうち、文字「SiOFUL」が始まる位置*/
var FADE = 10;							/*文字の手前、この高さ(px)で塩がすっと消える*/
var AXIS = {x: -0.450, y: 0.893};		/*ロゴの傾きの時の、口の向き*/

/*時間割(クリックしてからの秒数)*/
var FLIP_TIME = 0.72;
var SHAKES = [0.86, 1.24, 1.62];
var SHAKE_TIME = 0.26;
var T_WHITE = 2.35, WHITE_TIME = 0.75;
var T_LEAVE = 3.4, LEAVE_TIME = 1.15;

var startedAt = null, done = false, grains = [], shaken = 0, leaving = false;
var W = 0, H = 0, DPR = 1;

function clamp01(v) {return v < 0 ? 0 : v > 1 ? 1 : v;}
function rand(a, b) {return a + Math.random() * (b - a);}
/*勢いよく回って、少し行き過ぎてから戻る*/
function easeFlip(t) {
	var e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
	return e + Math.sin(Math.PI * clamp01((t - 0.55) / 0.45)) * 0.07;
}

function resize() {
	W = window.innerWidth;
	H = window.innerHeight;
	DPR = Math.min(window.devicePixelRatio || 1, 2);
	canvas.width = Math.round(W * DPR);
	canvas.height = Math.round(H * DPR);
}

/*瓶の姿勢。angle=角度, stay=立ち位置に残る割合(1=立っている, 0=ロゴの位置), hop=持ち上げる量, push=口の向きに振る量*/
function pose(angle, stay, hop, push) {
	var x = AXIS.x * push + STAND_X * stay, y = AXIS.y * push + STAND_Y * stay - hop;
	var t = "translate(" + x.toFixed(2) + " " + y.toFixed(2) + ") rotate(" + angle.toFixed(2) + " " + CX + " " + CY + ")";
	bottle.setAttribute("transform", t);
}

/*口の位置と向きを、画面上の座標にする*/
function mouthOnScreen() {
	var m = bottle.getScreenCTM();
	var a = svg.createSVGPoint(), b = svg.createSVGPoint();
	a.x = MOUTH.x; a.y = MOUTH.y;
	b.x = MOUTH.x + AXIS.x * 10; b.y = MOUTH.y + AXIS.y * 10;
	a = a.matrixTransform(m);
	b = b.matrixTransform(m);
	var len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
	return {x: a.x, y: a.y, dx: (b.x - a.x) / len, dy: (b.y - a.y) / len, unit: len / 10};
}

function pour(count, speed) {
	var m = mouthOnScreen();
	for (var i = 0; i < count; i++) {
		var across = rand(-9, 9) * m.unit;
		var v = rand(speed * 0.25, speed);
		var big = Math.random() < 0.1;
		grains.push({
			x: m.x - m.dy * across + m.dx * rand(0, 3),
			y: m.y + m.dx * across + m.dy * rand(0, 3),
			vx: m.dx * v + rand(-14, 14),
			vy: m.dy * v + rand(-6, 14),
			s: big ? rand(2.4, 3.2) : rand(1, 2.1),
			r: rand(0, 6.28), vr: rand(-6, 6),
			a: rand(0.75, 1)
		});
	}
}

function drawGrains(dt) {
	ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
	ctx.clearRect(0, 0, W, H);
	ctx.fillStyle = "#fff";
	/*塩は、文字にかかる手前で消す*/
	var box = svg.getBoundingClientRect();
	var limit = box.top + box.height * TEXT_TOP - 2;
	for (var i = grains.length - 1; i >= 0; i--) {
		var g = grains[i];
		g.vy += 110 * dt;
		g.vx *= 1 - Math.min(1, dt * 0.9);
		g.x += g.vx * dt;
		g.y += g.vy * dt;
		g.r += g.vr * dt;
		if (g.y + g.s >= limit) {grains.splice(i, 1); continue;}
		var c = Math.cos(g.r) * DPR, s = Math.sin(g.r) * DPR;
		ctx.setTransform(c, s, -s, c, g.x * DPR, g.y * DPR);
		ctx.globalAlpha = g.a * clamp01((limit - g.y - g.s) / FADE);
		ctx.fillRect(-g.s / 2, -g.s / 2, g.s, g.s);
	}
	ctx.globalAlpha = 1;
}

/*TOPの動画は、画面が開いた瞬間に最初から流す*/
function restartVideos() {
	videos.forEach(function (v) {
		try {v.currentTime = 0;} catch (e) {}
		var p = v.play();
		if (p && p.catch) p.catch(function () {});
	});
}

function finish() {
	if (done) return;
	done = true;
	root.classList.remove("has-opening");
	window.scrollTo(0, 0);
	if ("scrollRestoration" in history) history.scrollRestoration = "auto";
	overlay.parentNode.removeChild(overlay);
	window.removeEventListener("resize", resize);
	window.dispatchEvent(new Event("scroll"));
}

var last = 0, idleFrom = performance.now() / 1000;
function frame(ms) {
	if (done) return;
	var now = ms / 1000;
	var dt = Math.min(0.05, last ? now - last : 0.016);
	last = now;

	if (startedAt === null) {
		/*立ったまま、ときどき小さく揺れて「触れる」ことを知らせる*/
		var c = (now - idleFrom) % 3.4;
		var wig = (!reduce && c > 2.7) ? Math.sin((c - 2.7) / 0.7 * Math.PI * 4) * (1 - (c - 2.7) / 0.7) * 6 : 0;
		pose(STAND + wig, 1, 0, 0);
	} else {
		var t = now - startedAt;

		/*1. 持ち上がりながら、ひっくり返る*/
		var f = clamp01(t / FLIP_TIME);
		var angle = STAND * (1 - easeFlip(f));
		var stay = 1 - (f < 0.5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2);
		var hop = 10 * Math.sin(Math.PI * f);
		shadow.style.opacity = 1 - clamp01(t / 0.35);

		/*2. 三回ふって、塩を落とす*/
		var push = 0;
		SHAKES.forEach(function (at, i) {
			var k = (t - at) / SHAKE_TIME;
			if (k >= 0 && k <= 1) {
				var s = Math.sin(Math.PI * k);
				push += s * 9;
				angle -= s * 7;
			}
			if (t >= at + SHAKE_TIME * 0.45 && shaken === i) {
				shaken++;
				pour(5 + i * 2, 55 + i * 10);	/*塩の量(3回で約20粒)*/
			}
		});
		if (f >= 1) angle += Math.sin(t * 9) * 0.8;
		pose(angle, stay, hop, push);
		/*ふっている間は、少しずつこぼれ続ける*/
		if (t > SHAKES[0] && t < T_WHITE && Math.random() < 0.18) pour(1, 35);

		/*3. 画面全体が明るく真っ白になる*/
		var w = clamp01((t - T_WHITE) / WHITE_TIME);
		if (w > 0) {
			if (!glow.dataset.set) {
				var m = mouthOnScreen();
				glow.dataset.set = "1";
				glow.dataset.x = m.x;
				glow.dataset.y = m.y + 24;
				glow.dataset.max = Math.hypot(Math.max(m.x, W - m.x), Math.max(m.y, H - m.y)) / 48;
			}
			var e = w * w;
			glow.style.opacity = clamp01(w * 3);
			glow.style.transform = "translate(" + glow.dataset.x + "px," + glow.dataset.y + "px) scale(" + (0.05 + e * glow.dataset.max) + ")";
			white.style.opacity = clamp01((w - 0.45) / 0.55);
		}

		/*4. 白が引いて、TOPが開く*/
		if (t >= T_LEAVE && !leaving) {
			leaving = true;
			svg.style.visibility = canvas.style.visibility = glow.style.visibility = "hidden";
			overlay.style.background = "#fff";
			restartVideos();
			overlay.classList.add("is-leaving");
			setTimeout(finish, LEAVE_TIME * 1000 + 80);
		}
	}
	if (!leaving) drawGrains(dt);
	requestAnimationFrame(frame);
}

function start() {
	if (startedAt !== null) return;
	overlay.classList.add("is-running");
	/*次に開いた時は出さない(再読み込みでは、また出る)*/
	try {localStorage.setItem("siofulOpeningSeen", "1");} catch (e) {}
	if (reduce) {
		/*動きを減らす設定の人には、白くしてすぐTOPを開く*/
		startedAt = performance.now() / 1000 - T_WHITE;
		return;
	}
	startedAt = performance.now() / 1000;
}

window.scrollTo(0, 0);
resize();
window.addEventListener("resize", resize);
videos.forEach(function (v) {v.pause();});
overlay.addEventListener("click", start);
/*塩の演出(salt.js)など、後ろのサイトに操作が伝わらないようにする*/
["mousemove", "touchstart", "touchmove"].forEach(function (name) {
	overlay.addEventListener(name, function (e) {e.stopPropagation();}, {passive: true});
});
pose(STAND, 1, 0, 0);
overlay.focus({preventScroll: true});
requestAnimationFrame(frame);
})();
