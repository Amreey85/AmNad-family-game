import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { METRES, WORLD_METRES, WORLDS, type PickupKind, type Sim } from "./sim.ts";
import { CORAL, INK, cloudGeo, coinGeo, glow, makeBar, makeComet, makeHero, makePickup, sceneryGeos, sign, type Hero, type PilotId, type TrailId } from "./models.ts";

// Draws whatever the rules say is happening. Nothing here changes the outcome of a game.

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

type Look = { top: string; mid: string; low: string; ground: string; hill: string; road: string; edge: string; sun: string; light: string; stars: number; aurora: number; cloud: number };
const LOOKS: Look[] = [
  { top: "#2f9bff", mid: "#8fdcff", low: "#fff0cf", ground: "#74d06a", hill: "#4fc98d", road: "#fff6e6", edge: "#ff6b35", sun: "#fff6c8", light: "#fff3dc", stars: 0, aurora: 0, cloud: 1 },
  { top: "#ff6f91", mid: "#ffab7d", low: "#ffe9a8", ground: "#ffb3c6", hill: "#ff86a8", road: "#fff3f0", edge: "#f0357f", sun: "#fff2a8", light: "#ffe0c4", stars: 0, aurora: 0, cloud: 0.85 },
  { top: "#0a1040", mid: "#24409e", low: "#7fb2ff", ground: "#b9c4f0", hill: "#7f90d8", road: "#e9edff", edge: "#3d7bff", sun: "#e6eeff", light: "#cfdcff", stars: 1, aurora: 0, cloud: 0.25 },
  { top: "#052638", mid: "#0b6f80", low: "#9af5da", ground: "#dffaf4", hill: "#6fd9cd", road: "#ffffff", edge: "#16c7a3", sun: "#d8fff2", light: "#d4fff4", stars: 0.7, aurora: 1, cloud: 0.35 },
];

const SCENERY = 34; // per world
const CLOUDS = 16;
const HILLS = 26;
const COINS = 170;
const BITS = 260;
const DOTS = 7;

type Bit = { x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number; life: number; span: number; size: number };

export type Shot = "home" | "run" | "over";
export type Marker = { metres: number; name: string; sub: string; color?: string };

export class View {
  readonly canvas: HTMLCanvasElement;
  calm = false;
  shot: Shot = "home";
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(50, 1, 0.1, 260);
  private hero!: Hero;
  private heroKey = "";
  private sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private sun = new THREE.DirectionalLight("#fff", 2.3);
  private hemi = new THREE.HemisphereLight("#ffffff", "#8fd3a0", 0.75);
  private ground: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private road: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  private kerbs: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>[] = [];
  private roadTex: THREE.CanvasTexture;
  private scenery: THREE.InstancedMesh[] = [];
  private props: { off: number; z: number; s: number; r: number }[] = [];
  private hills: THREE.InstancedMesh;
  private clouds: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private planets = new THREE.Group();
  private coins: THREE.InstancedMesh;
  private dots: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private bits: Bit[] = [];
  private bitMesh: THREE.InstancedMesh;
  private bitNext = 0;
  private bars = Array.from({ length: 16 }, makeBar);
  private pickups = new Map<PickupKind, ReturnType<typeof makePickup>[]>();
  private comets = Array.from({ length: 4 }, () => ({ ...makeComet(), lane: new THREE.Mesh() as THREE.Mesh, ring: new THREE.Mesh() as THREE.Mesh }));
  private lasers: { group: THREE.Group; core: THREE.Mesh; shell: THREE.Mesh; pod: THREE.Mesh }[] = [];
  private blob: THREE.Mesh;
  private signs: { group: THREE.Group; x: number }[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();
  private camPos = new THREE.Vector3(6, 5, 8);
  private camLook = new THREE.Vector3();
  private look: Record<keyof Look, THREE.Color | number>;
  private w = 1;
  private h = 1;
  private dpr = Math.min(devicePixelRatio || 1, 2);
  private slow = 0;
  private shake = 0;
  private roll = 0;
  private pitch = 0;
  private bounce = 0;
  private fall = 0;
  private carry = 0;
  spin = 0; // home screen: turned by dragging
  private spinNow = 0;

  constructor(host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.canvas = this.renderer.domElement;
    this.canvas.setAttribute("aria-hidden", "true");
    host.appendChild(this.canvas);
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setPixelRatio(this.dpr);
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.42;
    pm.dispose();
    this.scene.fog = new THREE.Fog("#fff", 38, 130);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -12, right: 32, top: 18, bottom: -10, near: 1, far: 60 });
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target, this.hemi);

    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(200, 40, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sun: { value: new THREE.Color() }, at: { value: new THREE.Vector3(0.75, 0.3, -0.62).normalize() }, stars: { value: 0 }, aurora: { value: 0 }, t: { value: 0 } },
        vertexShader: "varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
        fragmentShader: `varying vec3 d; uniform vec3 top,mid,low,sun,at; uniform float stars,aurora,t;
          float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
          void main(){ vec3 n=normalize(d); float y=n.y;
            vec3 c=mix(low,mid,smoothstep(-.02,.26,y)); c=mix(c,top,smoothstep(.2,.75,y));
            float a=distance(n,at); c=mix(c,sun,smoothstep(.075,.068,a)); c+=sun*exp(-a*3.6)*.28;
            if(stars>.01){ vec2 g=vec2(atan(n.z,n.x)*34.,y*46.); vec2 id=floor(g); vec2 f=fract(g)-.5; float r=h(id);
              float s=smoothstep(.12,.0,length(f-(vec2(h(id+3.),h(id+7.))-.5)*.6))*step(.82,r); c+=s*stars*smoothstep(.02,.3,y)*(.65+.35*sin(t*2.+r*50.)); }
            if(aurora>.01){ float x=atan(n.z,n.x)*3.; float b=y-.36-.09*sin(x*1.7+t*.25)-.05*sin(x*3.9-t*.4);
              float k=smoothstep(-.02,.03,b)*exp(-max(b,0.)*7.)*(.7+.3*sin(x*16.+t)); c+=mix(vec3(.2,1.,.7),vec3(.35,.6,1.),clamp(b*4.,0.,1.))*k*aurora*.55; }
            gl_FragColor=vec4(c,1.);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);

    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 260), new THREE.MeshStandardMaterial({ roughness: 1 }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = -0.34;
    this.ground.receiveShadow = true;
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = "rgba(16,22,58,.13)";
    g.beginPath();
    g.moveTo(70, 30), g.lineTo(108, 64), g.lineTo(70, 98), g.lineTo(98, 98), g.lineTo(136, 64), g.lineTo(98, 30);
    g.fill();
    this.roadTex = new THREE.CanvasTexture(c);
    this.roadTex.wrapS = THREE.RepeatWrapping;
    this.roadTex.repeat.set(40, 1);
    this.roadTex.anisotropy = 8;
    this.roadTex.colorSpace = THREE.SRGBColorSpace;
    this.road = new THREE.Mesh(new THREE.BoxGeometry(160, 0.3, 3.4), new THREE.MeshStandardMaterial({ roughness: 0.6, map: this.roadTex }));
    this.road.position.y = -0.15;
    this.road.receiveShadow = true;
    for (const z of [-1.85, 1.85]) {
      const k = new THREE.Mesh(new THREE.BoxGeometry(160, 0.42, 0.3), new THREE.MeshStandardMaterial({ roughness: 0.45 }));
      k.position.set(0, -0.12, z);
      k.receiveShadow = true;
      this.kerbs.push(k);
    }
    this.scene.add(this.ground, this.road, ...this.kerbs);

    const paintMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
    for (let i = 0; i < SCENERY; i++) {
      const front = i % 6 === 5;
      this.props.push({ off: (i * 3.71 + (i % 3) * 1.3) % 126, z: front ? 5.6 + (i % 4) * 1.5 : -4.6 - ((i * 7.3) % 26), s: front ? 0.55 : 0.85 + ((i * 0.37) % 0.8), r: i * 1.7 });
    }
    for (const geo of sceneryGeos()) {
      const x = new THREE.InstancedMesh(geo, paintMat, SCENERY);
      x.castShadow = true;
      x.frustumCulled = false;
      this.scenery.push(x);
      this.scene.add(x);
    }
    this.hills = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 26, 16), new THREE.MeshStandardMaterial({ roughness: 0.95 }), HILLS);
    this.hills.frustumCulled = false;
    this.clouds = new THREE.InstancedMesh(cloudGeo(), new THREE.MeshStandardMaterial({ color: "#fff", roughness: 1, transparent: true, emissive: "#ffffff", emissiveIntensity: 0.25 }), CLOUDS);
    this.clouds.frustumCulled = false;
    const planet = (r: number, col: string, ring: string | null, p: [number, number, number]) => {
      const o = new THREE.Group();
      o.add(new THREE.Mesh(new THREE.SphereGeometry(r, 36, 24), new THREE.MeshStandardMaterial({ color: col, roughness: 0.7, fog: false })));
      if (ring) {
        const t = new THREE.Mesh(new THREE.TorusGeometry(r * 1.6, r * 0.13, 8, 64), new THREE.MeshStandardMaterial({ color: ring, fog: false }));
        t.scale.z = 0.18;
        t.rotation.set(1.25, 0.35, 0);
        o.add(t);
      }
      o.position.set(...p);
      this.planets.add(o);
    };
    planet(9, "#ff9a5c", "#ffe0a8", [105, 44, -88]);
    planet(4.5, "#5ce1c6", null, [60, 56, -110]);
    planet(3, "#ff7d9c", null, [140, 28, -60]);
    this.scene.add(this.hills, this.clouds, this.planets);

    this.coins = new THREE.InstancedMesh(coinGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.45, roughness: 0.25, emissive: "#a35a00", emissiveIntensity: 0.35 }), COINS);
    this.coins.frustumCulled = false;
    this.coins.castShadow = true;
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 10, 8), glow("#ffffff", 0.75), DOTS);
    this.dots.frustumCulled = false;
    this.bitMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), BITS);
    this.bitMesh.frustumCulled = false;
    for (let i = 0; i < BITS; i++) {
      this.bits.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, life: 0, span: 1, size: 0 });
      this.bitMesh.setColorAt(i, this.c.set("#fff"));
      this.bitMesh.setMatrixAt(i, this.m.makeScale(0, 0, 0));
    }
    this.scene.add(this.coins, this.dots, this.bitMesh);

    for (const b of this.bars) this.scene.add(b.group);
    for (const k of this.comets) {
      const lane = new THREE.MeshBasicMaterial({ color: CORAL, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
      k.lane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), lane);
      k.ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.1, 10, 36), glow(CORAL));
      this.scene.add(k.group, k.lane, k.ring);
    }
    for (let i = 0; i < 3; i++) {
      const group = new THREE.Group();
      const cyl = new THREE.CylinderGeometry(1, 1, 60, 18, 1, true);
      cyl.rotateZ(Math.PI / 2);
      const core = new THREE.Mesh(cyl, glow("#ffffff"));
      const shell = new THREE.Mesh(cyl, new THREE.MeshBasicMaterial({ color: CORAL, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
      const pod = new THREE.Mesh(new THREE.SphereGeometry(0.6, 24, 16), new THREE.MeshPhysicalMaterial({ color: INK, clearcoat: 1, roughness: 0.3, emissive: CORAL, emissiveIntensity: 0.5 }));
      pod.position.x = -7;
      shell.position.x = core.position.x = 23;
      group.add(core, shell, pod);
      this.lasers.push({ group, core, shell, pod });
      this.scene.add(group);
    }
    for (const kind of ["shield", "magnet", "double", "turbo", "heart", "box"] as const) {
      const list = [makePickup(kind), makePickup(kind)];
      list.forEach((p) => this.scene.add(p.group));
      this.pickups.set(kind, list);
    }
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(0.8, 28), new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.28, depthWrite: false }));
    this.blob.rotation.x = -Math.PI / 2;
    this.scene.add(this.blob);

    this.look = Object.fromEntries(Object.entries(LOOKS[0]).map(([k, x]) => [k, typeof x === "string" ? new THREE.Color(x) : x])) as Record<keyof Look, THREE.Color | number>;
    this.setHero("bunny", "tangerine");
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
  }

  setHero(pilot: PilotId, trail: TrailId) {
    if (this.heroKey === pilot + trail) return;
    this.heroKey = pilot + trail;
    if (this.hero) {
      this.scene.remove(this.hero.group);
      free(this.hero.group);
    }
    this.hero = makeHero(pilot, trail);
    this.scene.add(this.hero.group);
    this.bounce = 1;
  }

  /** Banners on the route: your best, the family's best, the star goals. */
  setMarkers(list: Marker[]) {
    for (const s of this.signs) {
      this.scene.remove(s.group);
      free(s.group);
    }
    this.signs = list.map((k) => {
      const group = new THREE.Group();
      const col = k.color ?? INK;
      const pole = new THREE.CylinderGeometry(0.13, 0.16, 12.6, 14);
      const mat = new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.4, clearcoat: 0.7 });
      for (const z of [-3, 3]) {
        const p = new THREE.Mesh(pole, mat);
        p.position.set(0, 5.9, z);
        p.castShadow = true;
        group.add(p);
      }
      const face = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 1.7), new THREE.MeshBasicMaterial({ map: sign(k.name, k.sub, col), transparent: true, side: THREE.DoubleSide, toneMapped: false }));
      face.rotation.y = -Math.PI / 2;
      face.position.set(-0.2, 11.9, 0);
      group.add(face);
      this.scene.add(group);
      return { group, x: k.metres / METRES };
    });
  }

  private resize() {
    const p = this.canvas.parentElement!;
    this.w = p.clientWidth || 1;
    this.h = p.clientHeight || 1;
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
  }

  /** Where the ship is on the page, for score pops. */
  toPage(x: number, y: number) {
    this.v.set(x, y, 0).project(this.camera);
    return { x: ((this.v.x + 1) / 2) * this.w, y: ((1 - this.v.y) / 2) * this.h };
  }

  burst(x: number, y: number, n: number, colors: readonly string[], speed = 6, size = 0.13, gravity = 7, life = 0.8) {
    if (this.calm) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283;
      const u = Math.random() * 2 - 1;
      const k = speed * (0.35 + Math.random() * 0.65);
      const f = Math.sqrt(1 - u * u);
      this.bit(x, y, 0, Math.cos(a) * f * k, Math.sin(a) * f * k + speed * 0.15, u * k, gravity, life * (0.6 + Math.random() * 0.5), size * (0.6 + Math.random() * 0.8), colors[i % colors.length]);
    }
  }
  private bit(x: number, y: number, z: number, vx: number, vy: number, vz: number, g: number, life: number, size: number, color: string) {
    const i = this.bitNext++ % BITS;
    Object.assign(this.bits[i], { x, y, z, vx, vy, vz, g, life, span: life, size });
    this.bitMesh.setColorAt(i, this.c.set(color));
    this.bitMesh.instanceColor!.needsUpdate = true;
  }
  kick(amount: number) {
    if (!this.calm) this.shake = Math.max(this.shake, amount);
  }
  get trail() {
    return this.hero.trail;
  }

  frame(dt: number, raw: number, t: number, sim: Sim, held: boolean) {
    // Ease off on phones that can't keep up: softer picture first, then no shadows.
    this.slow = raw > 0.025 && raw < 0.2 ? this.slow + 1 : Math.max(0, this.slow - 0.4);
    if (this.slow > 50) {
      this.slow = 0;
      if (this.dpr > 1) this.renderer.setPixelRatio((this.dpr = Math.max(1, this.dpr - 0.35)));
      else if (this.renderer.shadowMap.enabled) {
        this.sun.castShadow = false;
        this.renderer.shadowMap.enabled = false;
      }
      this.resize();
    }
    this.paintWorld(dt, t, sim);
    this.drawHero(dt, t, sim, held);
    this.drawThings(dt, t, sim);
    this.drawBits(dt);
    this.moveCamera(dt, t, sim);
    this.renderer.render(this.scene, this.camera);
  }

  private paintWorld(dt: number, t: number, sim: Sim) {
    const x = sim.x;
    const world = Math.floor(sim.metres / WORLD_METRES) % WORLDS;
    const want = LOOKS[world];
    const L = this.look;
    const k = 1 - Math.exp(-(sim.time < 0.1 ? 60 : 1.6) * dt);
    for (const key of Object.keys(want) as (keyof Look)[]) {
      const v = want[key];
      if (typeof v === "string") (L[key] as THREE.Color).lerp(this.c.set(v), k);
      else (L[key] as number) = (L[key] as number) + (v - (L[key] as number)) * k;
    }
    const u = this.sky.material.uniforms;
    u.top.value.copy(L.top);
    u.mid.value.copy(L.mid);
    u.low.value.copy(L.low);
    u.sun.value.copy(L.sun);
    u.stars.value = L.stars;
    u.aurora.value = L.aurora;
    u.t.value = this.calm ? 0 : t;
    (this.scene.fog as THREE.Fog).color.copy(L.low as THREE.Color).lerp(L.mid as THREE.Color, 0.25);
    this.sun.color.copy(L.light as THREE.Color);
    this.hemi.color.copy(L.mid as THREE.Color).lerp(this.c.set("#ffffff"), 0.6);
    this.hemi.groundColor.copy(L.ground as THREE.Color);
    this.ground.material.color.copy(L.ground as THREE.Color);
    this.road.material.color.copy(L.road as THREE.Color);
    for (const kerb of this.kerbs) kerb.material.color.copy(L.edge as THREE.Color);
    this.sky.position.set(x, 0, 0);
    this.ground.position.x = this.road.position.x = x + 40;
    for (const kerb of this.kerbs) kerb.position.x = x + 40;
    this.roadTex.offset.x = ((x + 40) / 4) % 1;
    this.sun.position.set(x + 6, 24, 13);
    this.sun.target.position.set(x + 7, 0, -2);
    this.planets.position.x = x * 0.985;
    const night = L.stars as number;
    this.planets.visible = night > 0.05;
    this.planets.position.y = (1 - night) * -60;

    // Scenery belongs to a place on the route, so a new world rolls in from the horizon.
    const SPAN = 126;
    const zero = this.m.makeScale(0, 0, 0).clone();
    this.scenery.forEach((mesh, w) => {
      this.props.forEach((p, i) => {
        const at = p.off + Math.floor((x - 16 - p.off) / SPAN + 1) * SPAN;
        if (Math.floor((at * METRES) / WORLD_METRES) % WORLDS !== w || at < 0) return mesh.setMatrixAt(i, zero);
        mesh.setMatrixAt(i, this.m.compose(this.v.set(at, -0.34, p.z), this.q.setFromEuler(this.e.set(0, p.r, 0)), this.s.setScalar(p.s)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
    for (let i = 0; i < HILLS; i++) {
      const slowX = x * 0.72; // further away, so it slides by more slowly
      const off = i * 8.1;
      const at = off + Math.floor((x - slowX - 40 - off) / 210 + 1) * 210 + slowX;
      const r = 6 + ((i * 5.3) % 9);
      this.hills.setMatrixAt(i, this.m.compose(this.v.set(at, -2.2, -44 - ((i * 13) % 34)), this.q.identity(), this.s.set(r * 1.5, r * 0.85, r)));
      this.hills.setColorAt(i, this.c.copy(L.hill as THREE.Color).lerp(L.low as THREE.Color, 0.12 + (i % 3) * 0.14));
    }
    this.hills.instanceMatrix.needsUpdate = true;
    this.hills.instanceColor!.needsUpdate = true;
    this.clouds.material.opacity = L.cloud as number;
    for (let i = 0; i < CLOUDS; i++) {
      const slowX = x * 0.55 - (this.calm ? 0 : t * 0.4);
      const off = i * 11.4;
      const at = off + Math.floor((x - slowX - 34 - off) / 182 + 1) * 182 + slowX;
      this.clouds.setMatrixAt(i, this.m.compose(this.v.set(at, 13 + ((i * 4.7) % 13), -20 - ((i * 9) % 34)), this.q.identity(), this.s.setScalar(1.5 + ((i * 0.7) % 1.7))));
    }
    this.clouds.instanceMatrix.needsUpdate = true;
    for (const s of this.signs) {
      s.group.position.x = s.x;
      s.group.visible = s.x > x - 14 && s.x < x + 110;
    }
  }

  private drawHero(dt: number, t: number, sim: Sim, held: boolean) {
    const H = this.hero;
    const home = this.shot === "home";
    const over = this.shot === "over";
    this.fall = over ? this.fall + dt : 0;
    this.bounce = damp(this.bounce, 0, 4, dt);
    const ride = sim.ride;
    H.ship.visible = !ride;
    H.buggy.visible = ride === "buggy";
    H.glider.visible = ride === "glider";
    const bob = this.calm ? 0 : Math.sin(t * 2.1) * 0.12;
    const y = home ? 2.35 + bob : over ? Math.max(0.55, sim.y + 2.5 * this.fall - 9 * this.fall * this.fall) : sim.y;
    H.group.position.set(sim.x, y, 0);
    const pitch = home ? 0.14 + bob * 0.3 : over ? 0 : ride === "buggy" ? THREE.MathUtils.clamp(sim.vy * 0.02, -0.25, 0.25) : THREE.MathUtils.clamp(sim.vy * (0.42 / sim.level.maxUp), -0.42, 0.42);
    this.pitch = damp(this.pitch, pitch, 12, dt);
    this.roll = damp(this.roll, home ? 0 : sim.turbo > 0 && !this.calm ? this.roll + 7 * dt : Math.round(this.roll / 6.283) * 6.283 + THREE.MathUtils.clamp(-sim.vy * 0.02, -0.25, 0.25), sim.turbo > 0 ? 40 : 6, dt);
    this.spinNow = damp(this.spinNow, home ? this.spin + (this.calm ? 0 : Math.sin(t * 0.6) * 0.35) : 0, 6, dt);
    const spins = over && !this.calm ? Math.min(this.fall, 0.9) * -7 : 0;
    H.group.rotation.set(this.roll, this.spinNow, this.pitch + spins);
    const pop = 1 + Math.sin((1 - this.bounce) * 9) * this.bounce * 0.25;
    H.group.scale.setScalar(pop);
    const blink = !home && !over && sim.safe > 0 && sim.turbo <= 0 && Math.sin(t * 26) > 0.35;
    H.group.visible = !blink || this.calm;
    H.seat.position.set(ride === "buggy" ? -0.1 : ride === "glider" ? -0.1 : 0.14, ride === "buggy" ? 0.62 : ride === "glider" ? 0.42 : 0.68, 0);
    H.head.rotation.set(this.calm ? 0 : Math.sin(t * 1.7) * 0.07, home ? Math.sin(t * 0.8) * 0.3 : 0, -this.pitch * 0.5);
    H.ears.forEach((ear, i) => (ear.rotation.z = -sim.vy * (0.5 / sim.level.maxUp) * -1 + (this.calm ? 0 : Math.sin(t * 5 + i) * 0.05)));
    H.wheels.forEach((w) => (w.rotation.z = -sim.x * 3));
    const power = home ? 0.45 : over ? 0 : sim.turbo > 0 ? 2.1 : held ? 1.15 : 0.4;
    H.flames.forEach((f, i) => {
      const len = [1, 0.75, 0.5][i] * power * (this.calm ? 1 : 0.85 + Math.sin(t * 47 + i * 2) * 0.15);
      f.scale.y = damp(f.scale.y, Math.max(0.01, len), 22, dt);
    });
    H.bubble.visible = sim.shield && !home;
    H.bubble.scale.setScalar(1 + Math.sin(t * 4) * 0.03);
    this.blob.position.set(sim.x, 0.02, 0);
    const near = 1 - Math.min(1, y / 11);
    this.blob.scale.setScalar(0.7 + near * 0.6);
    (this.blob.material as THREE.MeshBasicMaterial).opacity = 0.1 + near * 0.25;

    if (!home && !over && (held || sim.turbo > 0 || ride)) {
      this.carry += dt * (this.calm ? 12 : sim.turbo > 0 ? 80 : 42);
      while (this.carry > 1) {
        this.carry -= 1;
        const col = H.rainbow || sim.turbo > 0 ? ["#ff3d5a", "#ff9a2e", "#ffd93d", "#2fd08a", "#3d9bff", "#a06bff"][Math.floor(t * 18) % 6] : H.trail[Math.floor(Math.random() * H.trail.length)];
        this.bit(sim.x - 1.15, sim.y + (Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.3, sim.speed * 0.45 - 3 * Math.random(), (Math.random() - 0.5) * 1.2 - 0.6, (Math.random() - 0.5) * 1.2, -0.4, 0.55, 0.17, col);
      }
    }
  }

  private drawThings(dt: number, t: number, sim: Sim) {
    const show = this.shot !== "home";
    const n = show ? Math.min(COINS, sim.coins.length) : 0;
    for (let i = 0; i < n; i++) {
      const c = sim.coins[i];
      this.coins.setMatrixAt(i, this.m.compose(this.v.set(c.x, c.y, 0), this.q.setFromEuler(this.e.set(0, (this.calm ? 0.9 : t * 3.2) + c.x * 0.35, 0)), this.s.setScalar(1)));
    }
    this.coins.count = n;
    this.coins.instanceMatrix.needsUpdate = true;

    this.bars.forEach((b, i) => {
      const d = show ? sim.bars[i] : undefined;
      b.group.visible = !!d;
      if (!d) return;
      b.group.position.set(d.x, d.y, 0);
      b.group.rotation.z = d.ang - Math.PI / 2;
      b.set(d.len);
      b.time.value = this.calm ? 0 : t + d.id;
    });
    for (const [kind, list] of this.pickups) {
      const live = show ? sim.pickups.filter((p) => p.kind === kind) : [];
      list.forEach((o, i) => {
        const p = live[i];
        o.group.visible = !!p;
        if (!p) return;
        o.group.position.set(p.x, p.y + (this.calm ? 0 : Math.sin(t * 2.4 + p.id) * 0.18), 0);
        o.inner.rotation.y = this.calm ? -0.6 : t * 1.8;
        o.ring.rotation.set(0, -1, 0);
        o.ring.scale.setScalar(1 + Math.sin(t * 5) * 0.05);
      });
    }
    this.comets.forEach((o, i) => {
      const c = show ? sim.comets.filter((q) => q.t >= 0)[i] : undefined;
      const warn = !!c && c.phase === "warn";
      o.group.visible = !!c && !warn;
      o.lane.visible = o.ring.visible = warn;
      if (!c) return;
      if (warn) {
        const k = c.t / sim.level.warn;
        const beat = this.calm ? 0.6 : 0.5 + 0.5 * Math.sin(c.t * (8 + k * 16));
        o.lane.position.set(sim.x + 22, c.y, 0);
        o.lane.scale.set(42, 0.9, 1);
        (o.lane.material as THREE.MeshBasicMaterial).opacity = 0.12 + beat * 0.25;
        o.ring.position.set(sim.x + 5.5, c.y, 0);
        o.ring.rotation.y = -Math.PI / 2.6;
        o.ring.scale.setScalar(1.5 - k * 0.6);
      } else {
        o.group.position.set(sim.x + c.dx, c.y, 0);
        o.rock.rotation.set(t * 6, t * 4, 0);
        o.tails.forEach((m, j) => (m.scale.y = [3.4, 2.5, 1.6][j] * (0.85 + Math.sin(t * 40 + j) * 0.15)));
      }
    });
    this.lasers.forEach((o, i) => {
      const l = show ? sim.lasers[i] : undefined;
      o.group.visible = !!l;
      if (!l) return;
      const fire = l.phase === "fire";
      o.group.position.set(sim.x, l.y, 0);
      const fade = fire ? Math.min(1, (1 - l.t) * 8 + 0.15) : 1;
      o.core.visible = fire;
      o.core.scale.set(1, 0.13 * fade, 0.13 * fade);
      const r = fire ? 0.3 * fade * (1 + (this.calm ? 0 : Math.sin(t * 60) * 0.12)) : 0.05 + 0.05 * (l.t / sim.level.warn);
      o.shell.scale.set(1, r, r);
      (o.shell.material as THREE.MeshBasicMaterial).opacity = fire ? 0.62 : 0.35 + 0.35 * (this.calm ? 0.5 : Math.sin(l.t * 18) * 0.5 + 0.5);
    });
    // A dotted line shows younger pilots which height they are flying at.
    const guide = show && sim.level.gap >= 1.5 && this.shot === "run" && sim.turbo <= 0;
    this.dots.visible = guide;
    if (guide) {
      const drift = this.calm ? 0 : (t * 2.4) % 1;
      for (let i = 0; i < DOTS; i++) this.dots.setMatrixAt(i, this.m.compose(this.v.set(sim.x + 1.7 + (i + drift) * 1.05, sim.y, 0), this.q.identity(), this.s.setScalar(1.15 - (i + drift) * 0.12)));
      this.dots.instanceMatrix.needsUpdate = true;
    }
    void dt;
  }

  private drawBits(dt: number) {
    this.bits.forEach((b, i) => {
      if (b.life <= 0 && b.size === 0) return;
      b.life -= dt;
      b.vy -= b.g * dt;
      const d = Math.exp(-1.6 * dt);
      b.vx *= d;
      b.vz *= d;
      b.x += b.vx * dt;
      b.y = Math.max(0.06, b.y + b.vy * dt);
      b.z += b.vz * dt;
      const k = b.life > 0 ? b.size * Math.min(1, (b.life / b.span) * 1.8) : (b.size = 0);
      this.bitMesh.setMatrixAt(i, this.m.compose(this.v.set(b.x, b.y, b.z), this.q.identity(), this.s.setScalar(k)));
    });
    this.bitMesh.instanceMatrix.needsUpdate = true;
  }

  private moveCamera(dt: number, t: number, sim: Sim) {
    const a = this.camera.aspect;
    const tall = THREE.MathUtils.clamp((1.35 - a) / 0.8, 0, 1); // 0 = wide screen, 1 = phone held upright
    const mix = THREE.MathUtils.lerp;
    const x = sim.x;
    let fov: number;
    const pos = this.v;
    const look = this.s;
    if (this.shot === "home") {
      // Wide screens leave room for the menu on the right.
      pos.set(x + mix(4.6, 4.9, tall), mix(3.2, 3.8, tall), mix(6.6, 11.4, tall));
      look.set(x + mix(1.7, 0.1, tall), mix(2.5, 1.2, tall), 0);
      fov = mix(38, 40, tall);
    } else {
      const y = sim.y;
      pos.set(x - mix(4.2, 10.5, tall), mix(5.6, 6.6, tall) + (y - 5) * mix(0.22, 0.34, tall), mix(15.4, 7.7, tall));
      look.set(x + mix(7.2, 3.7, tall), mix(4.7, 4.3, tall) + (y - 5) * mix(0.18, 0.2, tall), 0);
      fov = mix(44, 60, tall) + (this.calm ? 0 : sim.turbo > 0 ? 12 : (sim.speed / sim.level.speed[1]) * 3);
      if (this.shot === "over") {
        // The results card covers the lower half on a phone, so keep the ship above it.
        pos.set(x - 1.5, 3.4, mix(9, 11, tall));
        look.set(x + mix(0.4, 0, tall), mix(1.2, -1.3, tall), 0);
        fov = 46;
      }
    }
    // Kept relative to the ship, so the camera rides along and only eases between framings.
    const k = this.shot === "run" ? 4.2 : 2.6;
    const q = 1 - Math.exp(-(this.calm ? 40 : k) * dt);
    this.camPos.lerp(pos.setX(pos.x - x), q);
    this.camLook.lerp(look.setX(look.x - x), q);
    this.camera.fov = damp(this.camera.fov, fov, 4, dt);
    this.camera.updateProjectionMatrix();
    this.shake = damp(this.shake, 0, 7, dt);
    this.camera.position.copy(this.camPos);
    this.camera.position.x += x;
    this.camera.position.x += Math.sin(t * 71) * this.shake * 0.25;
    this.camera.position.y += Math.sin(t * 83) * this.shake * 0.25;
    this.camera.lookAt(this.v.copy(this.camLook).setX(this.camLook.x + x));
  }

  /** A new flight starts back at the start line: drop anything left hanging in the air. */
  clear() {
    for (const b of this.bits) b.life = b.size = 0;
  }
}

function free(o: THREE.Object3D) {
  o.traverse((n) => {
    const m = n as THREE.Mesh;
    m.geometry?.dispose?.();
    const mat = m.material as THREE.MeshBasicMaterial | undefined;
    mat?.map?.dispose();
    mat?.dispose?.();
  });
}
