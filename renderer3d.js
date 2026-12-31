(() => {
  "use strict";

  const RAIN_DROPS = 700;
  const RAIN_SPREAD = 18;
  const RAIN_HEIGHT = 8;

  const vertexSource = `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    attribute vec3 aColor;
    uniform mat4 uProjection;
    uniform mat4 uView;
    uniform vec3 uCamera;
    varying vec3 vNormal;
    varying vec3 vColor;
    varying vec3 vPosition;
    void main() {
      vNormal = aNormal;
      vColor = aColor;
      vPosition = aPosition;
      gl_Position = uProjection * uView * vec4(aPosition, 1.0);
    }
  `;
  const fragmentSource = `
    precision mediump float;
    uniform vec3 uCamera;
    uniform vec3 uFog;
    varying vec3 vNormal;
    varying vec3 vColor;
    varying vec3 vPosition;
    void main() {
      vec3 light = normalize(vec3(-0.45, 0.28, 0.85));
      float diffuse = abs(dot(normalize(vNormal), light));
      float lighting = 0.68 + diffuse * 0.45;
      float fog = smoothstep(16.0, 34.0, distance(vPosition, uCamera));
      vec3 color = mix(vColor * lighting, uFog, fog * 0.68);
      gl_FragColor = vec4(color, 1.0);
    }
  `;

  function compile(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(`3D renderer shader failed: ${message}`);
    }
    return shader;
  }

  function createProgram(gl) {
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertexSource));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragmentSource));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const message = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error(`3D renderer program failed: ${message}`);
    }
    return program;
  }

  function normalize(vector) {
    const length = Math.hypot(vector[0], vector[1], vector[2]) || 1;
    return [vector[0] / length, vector[1] / length, vector[2] / length];
  }

  function cross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
  }

  function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  function lookAt(eye, target, up) {
    const z = normalize([eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]]);
    const x = normalize(cross(up, z));
    const y = cross(z, x);
    return new Float32Array([
      x[0], y[0], z[0], 0,
      x[1], y[1], z[1], 0,
      x[2], y[2], z[2], 0,
      -dot(x, eye), -dot(y, eye), -dot(z, eye), 1
    ]);
  }

  function perspective(fieldOfView, aspect, near, far) {
    const f = 1 / Math.tan(fieldOfView / 2);
    const range = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (near + far) * range, -1,
      0, 0, near * far * 2 * range, 0
    ]);
  }

  window.createCalyxRenderer = function createCalyxRenderer(canvas, world) {
    const gl = canvas.getContext("webgl", { antialias: true, alpha: false });
    if (!gl) throw new Error("WebGL is unavailable; Calyx requires a browser with WebGL enabled.");

    const program = createProgram(gl);
    const attributes = {
      position: gl.getAttribLocation(program, "aPosition"),
      normal: gl.getAttribLocation(program, "aNormal"),
      color: gl.getAttribLocation(program, "aColor")
    };
    const uniforms = {
      projection: gl.getUniformLocation(program, "uProjection"),
      view: gl.getUniformLocation(program, "uView"),
      camera: gl.getUniformLocation(program, "uCamera"),
      fog: gl.getUniformLocation(program, "uFog")
    };
    const staticBuffer = gl.createBuffer();
    const dynamicBuffer = gl.createBuffer();
    let staticCount = 0;
    let routeRevision = "";
    const rainSeeds = Array.from({ length: RAIN_DROPS }, () => [Math.random(), Math.random(), Math.random()]);
    const rainVertices = new Float32Array(RAIN_DROPS * 18);
    for (let i = 0; i < rainVertices.length; i += 9) {
      rainVertices.set([0, 0, 1, 0.47, 0.58, 0.54], i + 3);
    }

    function triangle(target, a, b, c, color) {
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const normal = normalize(cross(ab, ac));
      for (const point of [a, b, c]) {
        target.push(
          point[0], point[1], point[2],
          normal[0], normal[1], normal[2],
          color[0], color[1], color[2]
        );
      }
    }

    function quad(target, a, b, c, d, color) {
      triangle(target, a, b, c, color);
      triangle(target, a, c, d, color);
    }

    function box(target, x, y, z, width, depth, height, color, yaw = 0) {
      const cosine = Math.cos(yaw);
      const sine = Math.sin(yaw);
      const point = (px, py, pz) => [
        x + px * cosine - py * sine,
        y + px * sine + py * cosine,
        pz
      ];
      const x0 = -width / 2;
      const x1 = width / 2;
      const y0 = -depth / 2;
      const y1 = depth / 2;
      const z0 = z;
      const z1 = z + height;
      const p000 = point(x0, y0, z0);
      const p100 = point(x1, y0, z0);
      const p110 = point(x1, y1, z0);
      const p010 = point(x0, y1, z0);
      const p001 = point(x0, y0, z1);
      const p101 = point(x1, y0, z1);
      const p111 = point(x1, y1, z1);
      const p011 = point(x0, y1, z1);
      quad(target, p000, p100, p110, p010, color);
      quad(target, p001, p011, p111, p101, color);
      quad(target, p000, p001, p101, p100, color);
      quad(target, p100, p101, p111, p110, color);
      quad(target, p110, p111, p011, p010, color);
      quad(target, p010, p011, p001, p000, color);
    }

    function cylinder(target, x, y, z, radius, height, color, segments = 9, topRadius = radius) {
      for (let i = 0; i < segments; i += 1) {
        const a0 = Math.PI * 2 * i / segments;
        const a1 = Math.PI * 2 * (i + 1) / segments;
        const lower0 = [x + Math.cos(a0) * radius, y + Math.sin(a0) * radius, z];
        const lower1 = [x + Math.cos(a1) * radius, y + Math.sin(a1) * radius, z];
        const upper1 = [x + Math.cos(a1) * topRadius, y + Math.sin(a1) * topRadius, z + height];
        const upper0 = [x + Math.cos(a0) * topRadius, y + Math.sin(a0) * topRadius, z + height];
        quad(target, lower0, lower1, upper1, upper0, color);
        triangle(target, [x, y, z], lower1, lower0, color);
        triangle(target, [x, y, z + height], upper0, upper1, color);
      }
    }

    function planePoint(x, y, z, centerX, centerY, yaw, roll = 0.16) {
      const scaledX = x * 1.45;
      const scaledY = y * 1.15;
      const rolledZ = z - scaledY * Math.sin(roll) + scaledX * 0.045;
      const rolledY = scaledY * Math.cos(roll);
      return [
        centerX + scaledX * Math.cos(yaw) - rolledY * Math.sin(yaw),
        centerY + scaledX * Math.sin(yaw) + rolledY * Math.cos(yaw),
        rolledZ
      ];
    }

    function aircraft(target, centerX, centerY) {
      const yaw = 1.08;
      const detailBox = (localX, localY, z, width, depth, height, color, yawOffset = 0) => {
        const center = planePoint(localX, localY, z, centerX, centerY, yaw);
        box(target, center[0], center[1], center[2], width * 1.45, depth * 1.15, height, color, yaw + yawOffset);
      };
      const stations = [
        [-1.02, 0.055, 0.075, 0.43],
        [-0.82, 0.13, 0.14, 0.49],
        [-0.48, 0.18, 0.19, 0.53],
        [0.18, 0.16, 0.16, 0.53],
        [0.62, 0.105, 0.105, 0.48],
        [0.9, 0.045, 0.055, 0.44]
      ];
      const segments = 10;
      for (let section = 0; section < stations.length - 1; section += 1) {
        const [x0, ry0, rz0, z0] = stations[section];
        const [x1, ry1, rz1, z1] = stations[section + 1];
        for (let i = 0; i < segments; i += 1) {
          const a0 = Math.PI * 2 * i / segments;
          const a1 = Math.PI * 2 * (i + 1) / segments;
          const p = (x, ry, rz, baseZ, angle) => planePoint(
            x, Math.cos(angle) * ry, baseZ + Math.sin(angle) * rz,
            centerX, centerY, yaw
          );
          const color = i % 3 === 0 ? [0.42, 0.45, 0.39] : [0.34, 0.38, 0.34];
          quad(target,
            p(x0, ry0, rz0, z0, a0), p(x1, ry1, rz1, z1, a0),
            p(x1, ry1, rz1, z1, a1), p(x0, ry0, rz0, z0, a1), color);
        }
      }

      function wing(points, z, thickness, color, underside) {
        const center = points.reduce((sum, point) => [sum[0] + point[0] / points.length, sum[1] + point[1] / points.length], [0, 0]);
        const topCenter = planePoint(center[0], center[1], z + thickness, centerX, centerY, yaw);
        const bottomCenter = planePoint(center[0], center[1], z, centerX, centerY, yaw);
        for (let i = 0; i < points.length; i += 1) {
          const current = points[i];
          const next = points[(i + 1) % points.length];
          const topA = planePoint(current[0], current[1], z + thickness, centerX, centerY, yaw);
          const topB = planePoint(next[0], next[1], z + thickness, centerX, centerY, yaw);
          const bottomA = planePoint(current[0], current[1], z, centerX, centerY, yaw);
          const bottomB = planePoint(next[0], next[1], z, centerX, centerY, yaw);
          triangle(target, topCenter, topA, topB, color);
          quad(target, bottomA, bottomB, topB, topA, underside);
        }
      }

      wing([[-0.34, -0.07], [0.22, -0.06], [0.35, -0.4], [0.26, -0.67], [0.08, -0.84], [-0.2, -0.76], [-0.4, -0.43]], 0.5, 0.08, [0.4, 0.42, 0.36], [0.24, 0.28, 0.25]);
      wing([[-0.32, 0.04], [0.17, 0.04], [0.24, 0.2], [0.08, 0.3], [-0.24, 0.23]], 0.43, 0.07, [0.39, 0.41, 0.35], [0.23, 0.27, 0.24]);
      wing([[0.08, 0.55], [0.31, 0.47], [0.46, 0.68], [0.34, 0.94], [0.08, 1.1], [-0.16, 0.91]], 0.29, 0.075, [0.33, 0.35, 0.31], [0.19, 0.22, 0.2]);
      wing([[-0.16, -0.91], [0.12, -0.91], [0.2, -1.1], [0.04, -1.25], [-0.22, -1.16]], 0.27, 0.09, [0.32, 0.35, 0.31], [0.18, 0.22, 0.2]);
      wing([[0.55, -0.06], [0.89, -0.05], [0.97, -0.34], [0.79, -0.52], [0.6, -0.39]], 0.47, 0.08, [0.34, 0.37, 0.32], [0.2, 0.24, 0.22]);
      wing([[0.58, 0.05], [0.84, 0.06], [0.91, 0.23], [0.69, 0.33]], 0.4, 0.07, [0.35, 0.37, 0.32], [0.2, 0.24, 0.22]);

      const finFront = planePoint(0.52, -0.08, 0.54, centerX, centerY, yaw);
      const finBack = planePoint(0.98, -0.08, 0.54, centerX, centerY, yaw);
      const finTop = planePoint(0.77, -0.08, 0.88, centerX, centerY, yaw);
      const finFront2 = planePoint(0.52, 0.08, 0.54, centerX, centerY, yaw);
      const finBack2 = planePoint(0.98, 0.08, 0.54, centerX, centerY, yaw);
      const finTop2 = planePoint(0.77, 0.08, 0.88, centerX, centerY, yaw);
      triangle(target, finFront, finBack, finTop, [0.36, 0.39, 0.34]);
      triangle(target, finFront2, finTop2, finBack2, [0.32, 0.35, 0.3]);
      quad(target, finBack, finBack2, finTop2, finTop, [0.46, 0.43, 0.34]);

      const cockpit = planePoint(-0.52, 0, 0.72, centerX, centerY, yaw);
      sphere(target, cockpit[0], cockpit[1], cockpit[2], 0.14, 0.085, 0.065, [0.14, 0.27, 0.27], 10, 5);
      for (const windowX of [-0.15, 0.08, 0.29]) {
        const window = planePoint(windowX, 0.13, 0.57, centerX, centerY, yaw);
        sphere(target, window[0], window[1], window[2], 0.08, 0.035, 0.05, [0.13, 0.22, 0.21], 7, 4);
      }
      detailBox(-1.07, 0, 0.43, 0.09, 0.09, 0.09, [0.59, 0.47, 0.29]);
      detailBox(-0.22, -0.42, 0.61, 0.72, 0.045, 0.035, [0.67, 0.52, 0.32]);
      detailBox(-0.11, 0.2, 0.47, 0.055, 0.3, 0.04, [0.64, 0.48, 0.29], -0.24);
      detailBox(0.06, 0.25, 0.4, 0.05, 0.26, 0.035, [0.58, 0.38, 0.24], 0.31);
      detailBox(0.21, 0.29, 0.35, 0.055, 0.31, 0.035, [0.65, 0.44, 0.27], -0.38);
      detailBox(-0.91, -0.96, 0.31, 0.18, 0.38, 0.06, [0.49, 0.27, 0.17], 0.35);
      detailBox(0.12, 1.35, 0.28, 0.24, 0.34, 0.05, [0.53, 0.31, 0.18], -0.4);
      detailBox(0.17, 1.42, 0.34, 0.11, 0.08, 0.03, [0.77, 0.48, 0.25]);
      detailBox(0.22, 0.15, 0.57, 0.18, 0.065, 0.16, [0.12, 0.15, 0.13]);
      detailBox(0.19, 0.17, 0.47, 0.08, 0.09, 0.27, [0.65, 0.43, 0.25], 0.2);
      detailBox(0.36, 0.16, 0.49, 0.07, 0.09, 0.22, [0.56, 0.38, 0.23], -0.18);
      detailBox(-0.01, 0.17, 0.54, 0.28, 0.035, 0.035, [0.73, 0.44, 0.23], 0.15);
      detailBox(0.36, 0.52, 0.4, 0.4, 0.28, 0.08, [0.2, 0.23, 0.2], 0.14);
      detailBox(0.08, -0.57, 0.39, 0.26, 0.24, 0.07, [0.2, 0.23, 0.2], -0.2);
      const propeller = planePoint(-1.32, 0, 0.67, centerX, centerY, yaw);
      box(target, propeller[0], propeller[1], propeller[2], 0.07, 0.1, 0.55, [0.25, 0.28, 0.25], yaw);
      box(target, propeller[0], propeller[1], propeller[2] + 0.04, 0.07, 0.22, 0.08, [0.49, 0.35, 0.22], yaw);
      const snappedSpar = planePoint(0.03, 0.76, 0.33, centerX, centerY, yaw);
      box(target, snappedSpar[0], snappedSpar[1], snappedSpar[2], 0.07, 0.7, 0.08, [0.57, 0.37, 0.2], yaw + 0.22);
      const bentTail = planePoint(0.9, -0.1, 0.66, centerX, centerY, yaw);
      box(target, bentTail[0], bentTail[1], bentTail[2], 0.35, 0.12, 0.09, [0.48, 0.31, 0.2], yaw + 0.45);
      const brokenTip = planePoint(-0.11, 1.02, 0.24, centerX, centerY, yaw);
      box(target, brokenTip[0], brokenTip[1], brokenTip[2], 0.36, 0.42, 0.08, [0.43, 0.29, 0.19], yaw - 0.36);
    }

    function sphere(target, x, y, z, rx, ry, rz, color, segments = 8, rings = 5) {
      for (let ring = 0; ring < rings; ring += 1) {
        const phi0 = Math.PI * ring / rings;
        const phi1 = Math.PI * (ring + 1) / rings;
        for (let segment = 0; segment < segments; segment += 1) {
          const theta0 = Math.PI * 2 * segment / segments;
          const theta1 = Math.PI * 2 * (segment + 1) / segments;
          const vertex = (phi, theta) => [
            x + rx * Math.sin(phi) * Math.cos(theta),
            y + ry * Math.sin(phi) * Math.sin(theta),
            z + rz * Math.cos(phi)
          ];
          const a = vertex(phi0, theta0);
          const b = vertex(phi1, theta0);
          const c = vertex(phi1, theta1);
          const d = vertex(phi0, theta1);
          quad(target, a, b, c, d, color);
        }
      }
    }

    function tree(target, x, y, radius, height, seed, giant = false) {
      const bark = giant ? [0.34, 0.27, 0.18] : [0.3, 0.29, 0.2];
      cylinder(target, x, y, 0, radius, height, bark, 9, radius * 0.72);
      const roots = [
        [-1, -0.5], [1, -0.35], [-0.3, 1], [0.45, -1]
      ];
      for (const [dx, dy] of roots) {
        box(target, x + dx * radius * 0.75, y + dy * radius * 0.75, 0.03,
          radius * 1.4, radius * 0.34, radius * 0.32, [0.36, 0.28, 0.17], Math.atan2(dy, dx));
      }
      const crownZ = height * (giant ? 0.82 : 0.9);
      const crownSize = giant ? 2.1 : 1.05;
      const leafColors = [[0.18, 0.34, 0.2], [0.24, 0.4, 0.23], [0.3, 0.44, 0.25]];
      sphere(target, x, y, crownZ, crownSize, crownSize * 0.84, crownSize * 0.58, leafColors[seed % 3], 9, 5);
      for (let i = 0; i < (giant ? 5 : 3); i += 1) {
        const angle = seed * 1.7 + i * Math.PI * 2 / (giant ? 5 : 3);
        const offset = crownSize * 0.62;
        sphere(target, x + Math.cos(angle) * offset, y + Math.sin(angle) * offset,
          crownZ + (i % 2) * 0.25, crownSize * 0.56, crownSize * 0.5, crownSize * 0.36,
          leafColors[(seed + i + 1) % leafColors.length], 8, 4);
      }
    }

    function treehouse(target, x, y, seed) {
      tree(target, x, y, 0.34, 8.5 + seed % 2, seed, true);
      cylinder(target, x, y, 3.2, 1.5, 0.24, [0.42, 0.32, 0.2], 12);
      cylinder(target, x, y, 3.48, 1.32, 0.12, [0.62, 0.47, 0.29], 12);
      const cabinX = x - 0.75;
      const cabinY = y + 0.15;
      box(target, cabinX, cabinY, 3.58, 1.55, 1.22, 1.2, [0.43, 0.31, 0.19], 0.12);
      box(target, cabinX - 0.8, cabinY - 0.28, 3.88, 0.06, 0.34, 0.43, [0.77, 0.65, 0.39], 0.12);
      box(target, cabinX - 0.8, cabinY + 0.34, 3.88, 0.06, 0.34, 0.43, [0.77, 0.65, 0.39], 0.12);
      box(target, cabinX - 1.02, cabinY, 3.58, 0.12, 1.6, 0.12, [0.57, 0.42, 0.25], 0.12);
      const roofLeftFront = [cabinX - 0.9, cabinY - 0.78, 4.78];
      const roofRidgeFront = [cabinX, cabinY - 0.78, 5.3];
      const roofRightFront = [cabinX + 0.9, cabinY - 0.78, 4.78];
      const roofLeftBack = [cabinX - 0.9, cabinY + 0.78, 4.78];
      const roofRidgeBack = [cabinX, cabinY + 0.78, 5.3];
      const roofRightBack = [cabinX + 0.9, cabinY + 0.78, 4.78];
      quad(target, roofLeftFront, roofRidgeFront, roofRidgeBack, roofLeftBack, [0.24, 0.38, 0.22]);
      quad(target, roofRidgeFront, roofRightFront, roofRightBack, roofRidgeBack, [0.19, 0.32, 0.19]);
      triangle(target, roofLeftFront, roofRidgeFront, roofRightFront, [0.34, 0.39, 0.24]);
      triangle(target, roofLeftBack, roofRightBack, roofRidgeBack, [0.29, 0.35, 0.21]);
      box(target, x - 0.9, y + 0.35, 2.4, 0.16, 1.65, 1.15, [0.35, 0.29, 0.19], -0.22);
      sphere(target, x, y, 6.1, 2.3, 1.95, 1.1, [0.17, 0.32, 0.18], 10, 5);
      sphere(target, x - 1.35, y + 0.55, 5.85, 1.3, 1.1, 0.8, [0.22, 0.38, 0.2], 9, 4);
      sphere(target, x + 1.35, y - 0.6, 5.8, 1.25, 1.0, 0.82, [0.19, 0.34, 0.18], 9, 4);
    }

    function mast(target, x, y) {
      tree(target, x, y, 0.42, 8, 4, true);
      cylinder(target, x, y, 2.5, 1.25, 0.16, [0.48, 0.36, 0.2], 10);
      cylinder(target, x, y, 5.7, 0.9, 0.14, [0.58, 0.43, 0.23], 10);
      box(target, x, y, 6.35, 0.14, 0.14, 1.6, [0.65, 0.53, 0.31]);
      sphere(target, x, y, 7.65, 0.32, 0.32, 0.38, [0.92, 0.69, 0.28], 9, 5);
      box(target, x - 0.15, y, 7.15, 0.58, 0.48, 0.28, [0.6, 0.47, 0.25]);
    }

    // Faces along yaw; the hair sits slightly back so the face stays visible.
    function person(target, x, y, yaw, colors) {
      const cosine = Math.cos(yaw);
      const sine = Math.sin(yaw);
      const part = (forward, side, z, depth, width, height, color) => box(target,
        x + forward * cosine - side * sine, y + forward * sine + side * cosine,
        z, depth, width, height, color, yaw);
      for (const side of [-1, 1]) {
        part(0, side * 0.1, 0, 0.16, 0.14, 0.55, colors.legs);
        part(0, side * 0.28, 0.58, 0.13, 0.12, 0.6, colors.coat.map(channel => channel * 0.86));
      }
      part(0, 0, 0.5, 0.3, 0.44, 0.72, colors.coat);
      part(0, 0, 1.14, 0.36, 0.52, 0.12, colors.shawl);
      sphere(target, x, y, 1.42, 0.16, 0.16, 0.19, colors.skin, 9, 6);
      sphere(target, x - 0.04 * cosine, y - 0.04 * sine, 1.5, 0.17, 0.17, 0.15, colors.hair, 9, 5);
    }

    function createScene() {
      const vertices = [];
      const tileColors = {
        ".": [0.17, 0.23, 0.16],
        "~": [0.12, 0.31, 0.34],
        "V": [0.15, 0.29, 0.16]
      };
      box(vertices, world.width / 2, world.height / 2, -0.28, world.width, world.height, 0.28, [0.11, 0.16, 0.12]);

      for (let y = 0; y < world.height; y += 1) {
        for (let x = 0; x < world.width; x += 1) {
          const tile = world.getTile(x, y);
          const centerX = x + 0.5;
          const centerY = y + 0.5;
          const seed = (x * 19 + y * 31 + 7) % 17;

          if (tile === "." || tile === "~") {
            const variation = ((x * 11 + y * 7) % 5) * 0.008;
            const color = tileColors[tile].map(channel => channel + variation);
            box(vertices, centerX, centerY, -0.02, 1, 1, 0.04, color);
            if (tile === "~" && !world.state.waterDiverted) {
              box(vertices, centerX, centerY, 0.04, 0.98, 0.98, 0.045, [0.11, 0.34, 0.37]);
            }
          } else if (tile === "#") {
            const height = 5.4 + (seed % 5) * 0.55;
            tree(vertices, centerX, centerY, 0.24 + (seed % 3) * 0.035, height, seed);
          } else if (tile === "P") {
            tree(vertices, centerX, centerY, 0.62, 9.5, seed, true);
          } else if (tile === "R") {
            box(vertices, centerX, centerY, 0.02, 1.02, 1.02, 1.2, [0.27, 0.24, 0.16]);
            box(vertices, centerX, centerY, 1.05, 1.3, 0.25, 0.24, [0.43, 0.34, 0.2], (seed % 3) * 0.18);
          } else if (tile === "B") {
            for (let vine = 0; vine < 4; vine += 1) {
              box(vertices, centerX + (vine - 1.5) * 0.2, centerY, 0.05, 0.09, 0.1, 2.8 + (vine % 2) * 0.5, [0.18, 0.34, 0.19]);
            }
            sphere(vertices, centerX, centerY, 2.3, 0.72, 0.65, 0.72, [0.2, 0.36, 0.18], 8, 4);
          } else if (tile === "C") {
            box(vertices, centerX, centerY, 0.02, 1, 1, 2.8, [0.43, 0.36, 0.23]);
            box(vertices, centerX, centerY, 2.82, 1.12, 1.12, 0.18, [0.64, 0.5, 0.28]);
          } else if (tile === "V") {
            box(vertices, centerX, centerY, 0.05, 0.16, 0.16, 2.7, [0.34, 0.26, 0.16]);
          }
        }
      }

      for (const sprite of world.sprites) {
        if (sprite.type === "plane") aircraft(vertices, sprite.x, sprite.y);
        else if (sprite.type === "treehouse") treehouse(vertices, sprite.x, sprite.y, Math.floor(sprite.x + sprite.y));
        else if (sprite.type === "broadPlant") {
          for (let i = 0; i < 6; i += 1) {
            const angle = i * Math.PI / 3;
            box(vertices, sprite.x + Math.cos(angle) * 0.4, sprite.y + Math.sin(angle) * 0.4,
              0.04, 0.85, 0.19, 0.08, [0.24, 0.43, 0.23], angle);
          }
        } else if (sprite.type === "rootLamp") {
          cylinder(vertices, sprite.x, sprite.y, 0, 0.11, 1.25, [0.36, 0.28, 0.16], 7);
          sphere(vertices, sprite.x, sprite.y, 1.4, 0.22, 0.22, 0.3, [0.85, 0.64, 0.28], 8, 4);
        } else if (sprite.type === "fungus") {
          cylinder(vertices, sprite.x, sprite.y, 0, 0.09, 0.42, [0.42, 0.38, 0.25], 7);
          sphere(vertices, sprite.x, sprite.y, 0.55, 0.42, 0.35, 0.2, [0.52, 0.64, 0.37], 8, 4);
        } else if (sprite.type === "hangingVines") {
          for (let vine = 0; vine < 5; vine += 1) {
            box(vertices, sprite.x + (vine - 2) * 0.24, sprite.y, 1.2, 0.06, 0.06, 2.2 + (vine % 3) * 0.28, [0.2, 0.36, 0.2]);
          }
        } else if (sprite.type === "anchor") {
          cylinder(vertices, sprite.x, sprite.y, 0, 0.08, 1.1, [0.54, 0.42, 0.22], 7);
          sphere(vertices, sprite.x, sprite.y, 1.25, 0.22, 0.22, 0.22, [0.68, 0.83, 0.38], 8, 4);
        } else if (sprite.type === "resinBloom") {
          cylinder(vertices, sprite.x, sprite.y, 0, 0.07, 0.48, [0.25, 0.34, 0.18], 7);
          box(vertices, sprite.x - 0.18, sprite.y, 0.24, 0.42, 0.12, 0.06, [0.31, 0.43, 0.21], -0.35);
          box(vertices, sprite.x + 0.17, sprite.y + 0.04, 0.32, 0.44, 0.12, 0.06, [0.36, 0.48, 0.23], 0.35);
          if (!world.state.resinHarvested) {
            sphere(vertices, sprite.x, sprite.y, 0.72, 0.2, 0.2, 0.28, [0.86, 0.6, 0.19], 8, 5);
          }
        } else if (sprite.type === "survivor") {
          person(vertices, sprite.x, sprite.y, Math.PI, {
            legs: [0.2, 0.24, 0.19], coat: [0.56, 0.36, 0.22], shawl: [0.42, 0.58, 0.33],
            skin: [0.71, 0.54, 0.4], hair: [0.17, 0.14, 0.11]
          });
        } else if (sprite.type === "valve") {
          cylinder(vertices, sprite.x, sprite.y, 0, 0.4, 0.12, [0.25, 0.23, 0.17], 10);
          box(vertices, sprite.x - 0.28, sprite.y, 0.45, 0.5, 0.34, 0.28, [0.39, 0.32, 0.21]);
          box(vertices, sprite.x + 0.28, sprite.y, 0.45, 0.5, 0.34, 0.28, [0.39, 0.32, 0.21]);
          sphere(vertices, sprite.x, sprite.y, 0.45, 0.11, 0.2, 0.2,
            world.state.waterDiverted ? [0.89, 0.59, 0.17] : [0.16, 0.15, 0.12], 8, 5);
          cylinder(vertices, sprite.x, sprite.y, 0.58, 0.055, 0.48, [0.49, 0.38, 0.23], 8);
          box(vertices, sprite.x, sprite.y, 1.06, 0.56, 0.12, 0.12, [0.65, 0.49, 0.25]);
        }
      }

      mast(vertices, world.mast.x, world.mast.y);
      sphere(vertices, world.beacon.x, world.beacon.y, 7.6, 0.3, 0.3, 0.36, [0.97, 0.77, 0.34], 9, 5);

      if (world.state.bridgeOpen) {
        for (let plank = 0; plank < 7; plank += 1) {
          box(vertices, 17.0 + plank * 0.48, 8.5, 0.08, 0.44, 1.1, 0.12, [0.36, 0.31, 0.19], 0.04);
        }
      } else {
        for (let vine = 0; vine < 9; vine += 1) {
          box(vertices, 18.5 + (vine % 3) * 0.16, 8.05 + Math.floor(vine / 3) * 0.38,
            0.08, 0.08, 0.08, 1.4 + (vine % 2) * 0.6, [0.18, 0.37, 0.19], 0.08 * vine);
        }
      }
      return vertices;
    }

    function createWarden() {
      if (!world.state.waterDiverted) return [];
      const vertices = [];
      const { x, y } = world.warden;
      person(vertices, x, y, world.warden.facing, {
        legs: [0.2, 0.22, 0.18], coat: [0.32, 0.35, 0.27], shawl: [0.6, 0.27, 0.18],
        skin: [0.66, 0.52, 0.38], hair: [0.2, 0.24, 0.18]
      });
      if (world.warden.alert > 0) sphere(vertices, x, y, 1.86, 0.05, 0.05, 0.05, [0.95, 0.4, 0.24], 8, 4);
      return vertices;
    }

    // Streaks are fixed in the world and wrap around the camera, so walking moves through the rain.
    function updateRain(eye, seconds) {
      const wrap = (value, center, span) => center + ((value - center) % span + span * 1.5) % span - span / 2;
      for (let i = 0; i < RAIN_DROPS; i += 1) {
        const [seedX, seedY, seedZ] = rainSeeds[i];
        const x = wrap(seedX * RAIN_SPREAD, eye[0], RAIN_SPREAD);
        const y = wrap(seedY * RAIN_SPREAD, eye[1], RAIN_SPREAD);
        const z = RAIN_HEIGHT * (1 - (seedZ + seconds * 1.5) % 1);
        const offset = i * 18;
        rainVertices[offset] = x;
        rainVertices[offset + 1] = y;
        rainVertices[offset + 2] = z;
        rainVertices[offset + 9] = x + 0.03;
        rainVertices[offset + 10] = y + 0.02;
        rainVertices[offset + 11] = z + 0.34;
      }
    }

    function createWeapon() {
      if (!world.state.started || world.state.finished) return [];
      const vertices = [];
      const { player, state } = world;
      const forwardX = Math.cos(player.angle);
      const forwardY = Math.sin(player.angle);
      const rightX = Math.sin(player.angle);
      const rightY = -Math.cos(player.angle);
      const eyeHeight = 1.62 + Math.sin(player.walkBob) * 0.025;
      const forwardOffset = 0.9;
      const heightOffset = -0.43 + Math.sin(player.walkBob * 2) * 0.012;
      const point = (right, forward, height) => [
        player.x + forwardX * (forwardOffset + forward) + rightX * right,
        player.y + forwardY * (forwardOffset + forward) + rightY * right,
        eyeHeight + heightOffset + height
      ];
      const part = (right, forward, height, length, width, tall, color) => {
        const center = point(right, forward, height);
        box(vertices, center[0], center[1], center[2] - tall / 2, length, width, tall, color, player.angle);
      };
      const tube = (right, start, end, height, radius, color) => {
        const segments = 10;
        const ring = (forward, angle) => point(
          right + Math.cos(angle) * radius,
          forward,
          height + Math.sin(angle) * radius
        );
        for (let i = 0; i < segments; i += 1) {
          const a0 = Math.PI * 2 * i / segments;
          const a1 = Math.PI * 2 * (i + 1) / segments;
          quad(vertices, ring(start, a0), ring(end, a0), ring(end, a1), ring(start, a1), color);
        }
      };

      part(0.58, 0.67, -0.69, 0.55, 0.23, 0.23, [0.17, 0.13, 0.08]);
      part(0.42, 0.76, -0.62, 0.28, 0.17, 0.34, [0.3, 0.19, 0.08]);
      part(0.38, 0.99, -0.43, 0.36, 0.22, 0.16, [0.61, 0.39, 0.1]);
      tube(0.38, 1.05, 1.55, -0.36, 0.035, [0.72, 0.49, 0.13]);
      part(0.38, 1.52, -0.36, 0.08, 0.28, 0.065, [0.86, 0.65, 0.23]);
      tube(0.38, 1.2, 1.25, -0.36, 0.043, [0.92, 0.71, 0.28]);
      tube(0.24, 1.51, 2.08, -0.34, 0.024, [0.82, 0.63, 0.22]);
      tube(0.52, 1.51, 2.08, -0.34, 0.024, [0.82, 0.63, 0.22]);

      return vertices;
    }

    function upload(buffer, vertices, usage) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, vertices instanceof Float32Array ? vertices : new Float32Array(vertices), usage);
    }

    function bindBuffer(buffer) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      const stride = 9 * Float32Array.BYTES_PER_ELEMENT;
      gl.enableVertexAttribArray(attributes.position);
      gl.vertexAttribPointer(attributes.position, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(attributes.normal);
      gl.vertexAttribPointer(attributes.normal, 3, gl.FLOAT, false, stride, 3 * Float32Array.BYTES_PER_ELEMENT);
      gl.enableVertexAttribArray(attributes.color);
      gl.vertexAttribPointer(attributes.color, 3, gl.FLOAT, false, stride, 6 * Float32Array.BYTES_PER_ELEMENT);
    }

    function updateStaticMesh() {
      const staticVertices = createScene();
      staticCount = staticVertices.length / 9;
      upload(staticBuffer, staticVertices, gl.STATIC_DRAW);
      routeRevision = `${world.state.bridgeOpen}:${world.state.waterDiverted}:${world.state.resinHarvested}`;
    }

    function draw() {
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
      const width = Math.max(1, Math.round(canvas.clientWidth * pixelRatio));
      const height = Math.max(1, Math.round(canvas.clientHeight * pixelRatio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.clearColor(0.2, 0.29, 0.23, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);

      const revision = `${world.state.bridgeOpen}:${world.state.waterDiverted}:${world.state.resinHarvested}`;
      if (revision !== routeRevision) updateStaticMesh();
      const eye = [world.player.x, world.player.y, 1.62 + Math.sin(world.player.walkBob) * 0.025];
      const direction = [Math.cos(world.player.angle), Math.sin(world.player.angle)];
      const horizontalLook = Math.cos(world.player.pitch);
      const target = [
        eye[0] + direction[0] * horizontalLook,
        eye[1] + direction[1] * horizontalLook,
        eye[2] + Math.sin(world.player.pitch)
      ];
      const viewMatrix = lookAt(eye, target, [0, 0, 1]);
      const projectionMatrix = perspective(Math.PI / 2.4, canvas.width / canvas.height, 0.08, 90);
      gl.uniformMatrix4fv(uniforms.projection, false, projectionMatrix);
      gl.uniformMatrix4fv(uniforms.view, false, viewMatrix);
      gl.uniform3fv(uniforms.camera, eye);
      gl.uniform3f(uniforms.fog, 0.2, 0.29, 0.23);

      bindBuffer(staticBuffer);
      gl.drawArrays(gl.TRIANGLES, 0, staticCount);

      const dynamicVertices = createWarden();
      if (dynamicVertices.length) {
        upload(dynamicBuffer, dynamicVertices, gl.DYNAMIC_DRAW);
        bindBuffer(dynamicBuffer);
        gl.drawArrays(gl.TRIANGLES, 0, dynamicVertices.length / 9);
      }

      updateRain(eye, performance.now() / 1000);
      upload(dynamicBuffer, rainVertices, gl.DYNAMIC_DRAW);
      bindBuffer(dynamicBuffer);
      gl.drawArrays(gl.LINES, 0, RAIN_DROPS * 2);

      const weaponVertices = createWeapon();
      if (weaponVertices.length) {
        gl.disable(gl.DEPTH_TEST);
        upload(dynamicBuffer, weaponVertices, gl.DYNAMIC_DRAW);
        bindBuffer(dynamicBuffer);
        gl.drawArrays(gl.TRIANGLES, 0, weaponVertices.length / 9);
        gl.enable(gl.DEPTH_TEST);
      }
    }

    updateStaticMesh();
    return { draw };
  };
})();
