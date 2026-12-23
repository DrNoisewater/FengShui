// Photo mode: progressive path tracing of the current view.
import { renderer, scene, canvas, camera, skyFor, getQuality, drawFull, invalidate } from './view.js';

const $ = id => document.getElementById(id);
let photo = null, starting = false;
export const photoOn = () => photo;
// hide: editing helpers and overlays that shouldn't be in the picture
export async function startPhoto({ hide, night, toast }) {
  if (photo || starting) return; starting = true;
  document.body.classList.add('photo'); $('photo').hidden = false; $('photoStat').textContent = 'Preparing…';
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  let mod; try { mod = await import('three-gpu-pathtracer'); }
  catch (e) { console.error(e); starting = false; document.body.classList.remove('photo'); $('photo').hidden = true; toast('Photo mode isn’t available in this browser'); return; }
  const st = { vis: [], mats: [], geos: [], env: scene.environment, envI: scene.environmentIntensity };
  for (const o of hide) { st.vis.push([o, o.visible]); o.visible = false; }
  scene.traverse(o => { if (o.isLight && !o.isHemisphereLight && o.intensity <= 0) { st.vis.push([o, o.visible]); o.visible = false; } }); // unused lights cost samples
  // the path tracer writes material ids into each geometry, so meshes that share one need their own copy
  const uses = new Map(); scene.traverseVisible(o => { if (o.isMesh) uses.set(o.geometry, (uses.get(o.geometry) || 0) + 1); });
  scene.traverseVisible(o => { if (o.isMesh && uses.get(o.geometry) > 1) { st.geos.push([o, o.geometry]); o.geometry = o.geometry.clone(); } });
  // real refraction for glass
  scene.traverse(o => { const m = o.material; if (m?.userData?.glass && !st.mats.some(x => x[0] === m)) { st.mats.push([m, m.transparent, m.opacity, m.transmission]); m.transmission = 1; m.opacity = 1; m.transparent = false; } });
  // the sky dome lights the scene (hemisphere lights aren't path traced)
  scene.environment = skyFor(night); scene.environmentIntensity = night ? .4 : 1.1;
  const pt = new mod.WebGLPathTracer(renderer);
  pt.bounces = getQuality() === 'ultra' ? 8 : 5; pt.transmissiveBounces = 6; pt.filterGlossyFactor = .5;
  pt.minSamples = 2; pt.renderDelay = 0; pt.fadeDuration = 250; pt.tiles.set(2, 2); pt.rasterizeSceneCallback = drawFull;
  photo = { pt, st, key: '', max: getQuality() === 'fast' ? 400 : 2000, save: false }; starting = false;
  try { pt.setScene(scene, camera); } catch (e) { console.error(e); stopPhoto(); toast('Photo mode couldn’t prepare this scene'); return; }
  toast('Photo mode · the picture sharpens while the camera is still · move to reframe');
}
export function stopPhoto() {
  if (!photo) return; const { pt, st } = photo;
  for (const [o, v] of st.vis) o.visible = v;
  for (const [m, t, op, tr] of st.mats) { m.transparent = t; m.opacity = op; m.transmission = tr; }
  for (const [o, g] of st.geos) { o.geometry.dispose(); o.geometry = g; }
  scene.environment = st.env; scene.environmentIntensity = st.envI;
  pt.dispose(); photo = null; document.body.classList.remove('photo'); $('photo').hidden = true; invalidate(true);
}
export function stepPhoto(toast) {
  const p = photo, key = camera.position.toArray().concat(camera.quaternion.toArray(), [camera.fov, camera.aspect]).map(v => v.toFixed(4)).join();
  if (key !== p.key) { p.key = key; camera.updateMatrixWorld(); p.pt.updateCamera(); }
  if (p.pt.samples < p.max || p.save) p.pt.renderSample();
  if (p.save) { p.save = false; canvas.toBlob(b => { if (!b) return toast('Couldn’t save the picture'); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `home-${new Date().toISOString().slice(0, 10)}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Picture saved'); }, 'image/png'); }
  const n = Math.floor(p.pt.samples), s = p.pt.isCompiling ? 'Getting ready…' : n >= p.max ? 'Done' : `Sharpening · ${Math.round(n / p.max * 100)}%`;
  if ($('photoStat').textContent !== s) $('photoStat').textContent = s;
}
