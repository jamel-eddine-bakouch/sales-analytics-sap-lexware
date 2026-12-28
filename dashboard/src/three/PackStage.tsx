import { ORANGE } from "../format";
// The 3D product stage: a pack photo wrapped onto a pillow-bag shape, or a placeholder pack for products without a photo.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const smooth = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

function Env() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    (scene as any).environmentIntensity = 0.55;
    return () => pm.dispose();
  }, [gl, scene]);
  return null;
}

/** Plane bent into a pillow bag: thickest in the middle, zero at the seams. */
function pillowGeometry(w: number, h: number, bulge: number, ex: number) {
  const g = new THREE.PlaneGeometry(w, h, 40, 60), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / w + 0.5, v = pos.getY(i) / h + 0.5;
    const edge = smooth(Math.min(u, 1 - u) / 0.05) * smooth(Math.min(v, 1 - v) / 0.04);
    pos.setZ(i, bulge * edge * Math.pow(Math.max(0, Math.sin(Math.PI * u)), ex) * Math.pow(Math.max(0, Math.sin(Math.PI * v)), ex * 0.7));
  }
  g.computeVertexNormals();
  return g;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number) {
  const words = text.split(" "); let line = "", yy = y;
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, yy); line = w; yy += lh; } else line = t;
  }
  ctx.fillText(line, x, yy);
  return yy;
}

/** Neutral stand-in pack: tells the viewer a photo is missing and how to add one. */
export function placeholderTexture(name: string, code: string, category: string) {
  const c = document.createElement("canvas"); c.width = 680; c.height = 1024;
  const g = c.getContext("2d")!;
  const r = 40;
  g.beginPath(); g.roundRect(20, 20, 640, 984, r); g.closePath();
  const grad = g.createLinearGradient(0, 0, 680, 1024); grad.addColorStop(0, "#f7f8fa"); grad.addColorStop(1, "#e4e7ec");
  g.fillStyle = grad; g.fill();
  g.save(); g.clip();
  g.fillStyle = "#d9dde3"; for (let x = -1024; x < 1024; x += 26) { g.save(); g.translate(x, 0); g.rotate(-Math.PI / 4); g.fillRect(0, 0, 6, 2000); g.restore(); }
  g.globalAlpha = 0.85; g.fillStyle = "#f3f4f6"; g.fillRect(60, 210, 560, 600); g.globalAlpha = 1;
  g.fillStyle = "#cfd3d9"; g.fillRect(20, 20, 640, 70); g.fillRect(20, 934, 640, 70);
  g.restore();
  g.setLineDash([18, 14]); g.lineWidth = 6; g.strokeStyle = "#b8bec7"; g.beginPath(); g.roundRect(60, 210, 560, 600, 28); g.stroke(); g.setLineDash([]);
  g.fillStyle = ORANGE; g.beginPath(); g.arc(340, 330, 62, 0, 7); g.fill();
  g.fillStyle = "#fff"; g.font = "700 64px Urbanist, sans-serif"; g.textAlign = "center"; g.fillText(category.slice(0, 1), 340, 352);
  g.fillStyle = "#1f2125"; g.font = "800 50px Urbanist, sans-serif";
  const last = wrap(g, name, 340, 470, 480, 58);
  g.fillStyle = "#5e636e"; g.font = "600 30px Urbanist, sans-serif"; g.fillText(`${code} · ${category}`, 340, last + 52);
  g.fillStyle = "#1f2125"; g.beginPath(); g.roundRect(170, 690, 340, 64, 32); g.fill();
  g.fillStyle = "#fff"; g.font = "700 28px Urbanist, sans-serif"; g.fillText("NO PHOTO YET", 340, 732);
  g.fillStyle = "#7c8594"; g.font = "600 24px Urbanist, sans-serif"; g.fillText("add a photo to show the real pack", 340, 865);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function Pack({ texture, aspect, startedAt }: { texture: THREE.Texture; aspect: number; startedAt: number }) {
  const grp = useRef<THREE.Group>(null);
  const h = 25, w = h * aspect;
  const geo = useMemo(() => pillowGeometry(w, h, 2.5, 0.45), [w]);
  const mat = useMemo(() => new THREE.MeshPhysicalMaterial({
    map: texture, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 0.74, color: new THREE.Color(0.24, 0.24, 0.24),
    alphaTest: 0.5, roughness: 0.28, metalness: 0, specularIntensity: 0.18, envMapIntensity: 0.5,
  }), [texture]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, s = t - startedAt, inU = smooth(s / 0.9);
    if (!grp.current) return;
    grp.current.position.set((1 - inU) * 60, h / 2 - 0.4 + Math.sin(t * 1.6) * 0.2, 0);
    grp.current.rotation.set(0, -1.4 * (1 - inU) - 0.3 * inU + Math.sin(Math.max(0, s - 0.9) * 0.8) * 0.55 * inU, (1 - inU) * 0.18);
  });
  return (
    <group ref={grp}>
      <mesh geometry={geo} material={mat} />
      <mesh geometry={geo} material={mat} rotation={[0, Math.PI, 0]} />
    </group>
  );
}

const shadowTex = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d")!, r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, "rgba(20,24,32,.45)"); r.addColorStop(1, "rgba(20,24,32,0)"); g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
})();

function Podium() {
  const top = useMemo(() => {
    const c = document.createElement("canvas"); c.width = c.height = 1024;
    const g = c.getContext("2d")!; g.fillStyle = "#f7f8fa"; g.fillRect(0, 0, 1024, 1024); g.translate(512, 512);
    for (let r = 60; r < 500; r += 44) { g.strokeStyle = "#e3e6ea"; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
    g.strokeStyle = ORANGE; g.lineWidth = 10; g.setLineDash([90, 26]); g.beginPath(); g.arc(0, 0, 470, 0, 7); g.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, []);
  return (
    <group>
      <mesh position={[0, -1.2, 0]}>
        <cylinderGeometry args={[15, 15.6, 2.4, 96]} />
        {[0xe9ebef, 0xffffff, 0xdfe2e6].map((c, i) => <meshStandardMaterial key={i} attach={`material-${i}`} color={c} map={i === 1 ? top : null} roughness={0.45} />)}
      </mesh>
      {[[58, 58, 0.55, -2.38], [26, 9, 1, 0.04], [40, 18, 0.6, 0.03]].map(([w, d, o, y], i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]}>
          <planeGeometry args={[w, d]} />
          <meshBasicMaterial map={shadowTex} transparent opacity={o} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

function Rig({ zoom }: { zoom: number }) {
  useFrame(({ camera, clock }) => {
    const ang = -0.1 + Math.sin(clock.elapsedTime * 0.25) * 0.06, dist = 70 * zoom;
    camera.position.set(Math.sin(ang) * dist, 16 + 5 * zoom, Math.cos(ang) * dist);
    camera.lookAt(0, 15.5, 0);
  });
  return null;
}

function Product({ photoUrl, name, code, category }: { photoUrl?: string; name: string; code: string; category: string }) {
  const [tex, setTex] = useState<{ t: THREE.Texture; a: number } | null>(null);
  const { clock } = useThree();
  const [startedAt, setStartedAt] = useState(0);
  useEffect(() => {
    let alive = true;
    if (photoUrl) {
      new THREE.TextureLoader().load(photoUrl, (t) => {
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
        if (alive) { setTex({ t, a: (t.image as HTMLImageElement).width / (t.image as HTMLImageElement).height }); setStartedAt(clock.elapsedTime); }
      });
    } else {
      setTex({ t: placeholderTexture(name, code, category), a: 680 / 1024 }); setStartedAt(clock.elapsedTime);
    }
    return () => { alive = false; };
  }, [photoUrl, name]);
  if (!tex) return null;
  return <Pack key={`${code}-${photoUrl}`} texture={tex.t} aspect={tex.a} startedAt={startedAt} />;
}

export function PackStage(props: { photoUrl?: string; name: string; code: string; category: string; zoom: number }) {
  return (
    <Canvas camera={{ fov: 32, near: 1, far: 2000, position: [0, 20, 70] }} dpr={[1, 2]}
      gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true, toneMapping: THREE.NoToneMapping, outputColorSpace: THREE.SRGBColorSpace }}>
      <Env />
      <directionalLight position={[-260, 420, 520]} intensity={0.9} />
      <directionalLight position={[400, 120, 300]} intensity={0.35} />
      <directionalLight position={[120, 260, -500]} intensity={0.9} />
      <hemisphereLight args={[0xffffff, 0xd9dce1, 0.25]} />
      <Podium />
      <Product {...props} />
      <Rig zoom={props.zoom} />
    </Canvas>
  );
}
