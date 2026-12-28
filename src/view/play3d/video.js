// 映像:箱庭と同じ立体を、監視カメラの場所から撮って、2つの枠に映す(白黒)
import { perspVP } from '../../bridge/gl.js';
import { snow } from '../snow.js';
import { V, TONE, SNOWK, G, LG } from './config.js';
import { glc, S, size, grain, eyeOf, cvL, cvR, ent, lastEnt } from './state.js';

// 1つのカメラの映像を撮って、枠の画布 cv に置く。空間 e が無ければ空の地、snowy なら砂嵐。マスの外は白へ溶ける。映像は白黒
function shoot(cv, e, snowy, now, look, scene, people) {
  size(cv, true);
  const c = cv.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (!e) {
    c.fillStyle = '#ded8ca';
    c.fillRect(0, 0, cv.width, cv.height);
    return;
  }
  if (snowy) {
    snow(c, 0, 0, cv.width, cv.height, SNOWK, now);
    return;
  }
  const eye = eyeOf(e),
    dir = e.cam.info.dir;
  eye[2] += V.video.lift; // カメラのレンズの位置と向きから撮る
  // 窓と門は、決まった場所から撮る(前後の映像で、枠がぴったり重なるように)
  const mv = v => [v[0] + e.pos[0] - e.ref[0], v[1] + e.pos[1] - e.ref[1], v[2] - LG],
    from = e.cam.eye ? mv(e.cam.eye) : eye,
    to = e.cam.eye ? mv(e.cam.target) : [eye[0] + dir[0], eye[1] + dir[1], eye[2] + dir[2]];
  // 映るのは、この空間と、前後の道1マス、そこにいる人物だけ。道にいる人物は、空間の中の高さに合わせて持ち上げる
  const inView = people
    .filter(p => p.key === e.key || (p.near && e.key in p.near))
    .map(p => {
      const k = p.key === e.key ? 0 : p.near[e.key];
      return k ? { ...p, off: p.off.map(v => v + k), edge: p.edge && [p.edge[0] + k, p.edge[1] + k, p.edge[2], p.edge[3]] } : p;
    });
  const list = [...scene.own(e), ...inView],
    x = e.pos[0],
    y = e.pos[1],
    fa = e.floors.map(f => f.a),
    fb = e.floors.map(f => f.b);
  S.R.draw(list, {
    vp: perspVP(from, to, e.cam.fov, 1, 0.1, 60, true),
    viewport: [0, 0, cv.width, cv.height],
    clear: [1, 1, 1, 1],
    clip: [x + Math.min(...fa), x + Math.max(...fa) + 1, y + Math.min(...fb), y + Math.max(...fb) + 1],
    fade: V.video.fade,
    look: { ...look, tone: [0, TONE[1], TONE[2]], bg: [1, 1, 1] },
  });
  c.drawImage(glc, 0, glc.height - cv.height, cv.width, cv.height, 0, 0, cv.width, cv.height);
  grain(cv, c);
}

// 2つの枠に、いま映すものを決めて撮る。毎秒12コマ。2つあるときは、半コマずらして交代で撮る
export function drawVideos(now, w, look, scene, people) {
  const last = lastEnt(),
    right = S.cand != null ? ent(S.cand) : null,
    clearing = S.phase === 'clear' || S.phase === 'done';
  if (S.light && now - S.vidT < 1000 / (!clearing && right ? 24 : 12)) return;
  S.vidT = now;
  S.vidN++;
  const video = (cv, e, snowy) => shoot(cv, e, snowy, now, look, scene, people),
    empty = () => {
      video(cvR, null);
      S.blankR = false;
    };
  if (S.fx) {
    if (S.fx.stage < G.b) {
      video(cvL, last);
      video(cvR, S.fx.e);
    } else if (S.fx.stage === G.b) video(cvR, S.fx.e);
    else {
      video(cvL, last, true);
      empty();
    } // 空間が消えてから、足と道が伸び終わるまで、映像は砂嵐のまま
  } else if (clearing) {
    // 通しで歩く人物を、その場所のカメラが映す。通り過ぎたカメラは、上へ飛んでいく
    const here = w.key != null && ent(w.key);
    if (here && here !== S.follow) {
      if (S.follow && S.st.over[S.follow.key] !== here.key) S.follow.flyT = now; // 同じ枠で切り替わるときは、同じ1台のカメラなので、飛んでいかない
      S.follow = here;
    }
    video(cvL, S.follow || last);
    if (S.blankR) empty();
  } else if (!right) {
    video(cvL, last);
    if (S.blankR) empty();
  } else {
    S.blankR = true;
    if (!S.light) {
      video(cvL, last);
      video(cvR, right, S.selSnow);
    } else if (S.vidN % 2) video(cvL, last);
    else video(cvR, right, S.selSnow);
  }
}
