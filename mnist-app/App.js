import { useState, useRef, useEffect } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, Image, ActivityIndicator, SafeAreaView, ScrollView, Platform, StatusBar as RNStatusBar, Animated, Pressable, Easing } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import SignatureScreen from 'react-native-signature-canvas';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import { WebView } from 'react-native-webview';

import Constants from 'expo-constants';

// Dynamically use the IP address of the machine running the bundler
// If running in a web browser, use localhost
const hostname = Constants.expoConfig?.hostUri
  ? Constants.expoConfig.hostUri.split(':')[0]
  : 'localhost';

const API_URL = `http://${hostname}:8000/predict`;

const GALAXY_HTML = `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { background: transparent; overflow: hidden; width: 100vw; height: 100vh; }
  canvas { display: block; }
</style>
</head>
<body>
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
<script>
const W = window.innerWidth, H = window.innerHeight;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(W, H);
renderer.setClearColor(0x000000, 0); // Transparent background
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, W / H, 0.1, 1000);
camera.position.set(0, 0, 6.0); // Slightly further back

const COUNT = 12000;
// We need current, sphere target, and digit target arrays
const positions = new Float32Array(COUNT * 3);
const spherePos = new Float32Array(COUNT * 3);
const digitPos = new Float32Array(COUNT * 3);

const colors = new Float32Array(COUNT * 3);
const sphereColors = new Float32Array(COUNT * 3);
const digitColors = new Float32Array(COUNT * 3);

const sizes = new Float32Array(COUNT);
const sphereSizes = new Float32Array(COUNT);
const digitSizes = new Float32Array(COUNT);

// Colors matching the deep galaxy swirl reference
const colorPrimary = new THREE.Color('#1B3BFF'); // Deep Royal Blue
const colorAccent = new THREE.Color('#00FFFF'); // Radiant Cyan
const colorTertiary = new THREE.Color('#9D4EDD'); // Magical Violet/Purple

function noise(x, y, z) {
  return Math.sin(x * 3.1) * Math.cos(y * 4.2) * Math.sin(z * 5.3);
}

// Generate points for rough digits (0-9)
function isInsideDigit(x, y, d) {
  // Common segments for a 7-segment display style approximation
  const top = (x > -1.0 && x < 1.0 && y > 1.0 && y < 1.5);
  const mid = (x > -1.0 && x < 1.0 && y > -0.2 && y < 0.3);
  const bot = (x > -1.0 && x < 1.0 && y > -1.5 && y < -1.0);

  const tl = (x > -1.0 && x < -0.5 && y > 0.0 && y < 1.5);
  const tr = (x > 0.5 && x < 1.0 && y > 0.0 && y < 1.5);
  const bl = (x > -1.0 && x < -0.5 && y > -1.5 && y < 0.0);
  const br = (x > 0.5 && x < 1.0 && y > -1.5 && y < 0.0);

  // Quick center line for 1
  const centerVert = (x > -0.2 && x < 0.3 && y > -1.5 && y < 1.5);

  switch(d) {
    case 0: return top || bot || tl || tr || bl || br;
    case 1: return centerVert || bot || (x > -0.6 && x < 0.0 && y > 0.8 && y < 1.2); // with little hat
    case 2: return top || mid || bot || tr || bl;
    case 3: return top || mid || bot || tr || br;
    case 4: return tl || tr || mid || br;
    case 5: return top || tl || mid || br || bot;
    case 6: return top || tl || mid || bl || br || bot;
    case 7: return top || tr || br;
    case 8: return top || mid || bot || tl || tr || bl || br;
    case 9: return top || tl || tr || mid || br || bot;
  }
  return false;
}

// Helper to generate digit targets so we can call it on loop
function generateDigitTarget(digit) {
  for (let i = 0; i < COUNT; i++) {
    let dx, dy, dz;
    let found = false;
    for(let attempts = 0; attempts < 50; attempts++) {
      dx = (Math.random() - 0.5) * 2.5;
      dy = (Math.random() - 0.5) * 3.5;
      dz = (Math.random() - 0.5) * 0.6; // flat layer

      if (isInsideDigit(dx, dy, digit)) {
        found = true;
        break;
      }
    }

    // If couldn't find, scatter wildly nearby
    if (!found) {
      dx = (Math.random() - 0.5) * 3.0;
      dy = (Math.random() - 0.5) * 4.0;
      dz = (Math.random() - 0.5) * 1.5;
    }

    digitPos[i * 3]     = dx;
    digitPos[i * 3 + 1] = dy;
    digitPos[i * 3 + 2] = dz;

    // For the digit, make the edges cyan to make it glow
    let edgeCyan = (dx < -0.8 || dx > 0.8 || dy < -1.3 || dy > 1.3) ? true : false;
    if(Math.random() > 0.8) edgeCyan = !edgeCyan; // some noise
    let isPurple = Math.random() > 0.85 && !edgeCyan;

    let dc = edgeCyan ? colorAccent : (isPurple ? colorTertiary : colorPrimary);
    let dbrightness = edgeCyan ? 2.0 : (isPurple ? 1.5 : 1.0);

    digitColors[i * 3]     = Math.min(1, dc.r * dbrightness);
    digitColors[i * 3 + 1] = Math.min(1, dc.g * dbrightness);
    digitColors[i * 3 + 2] = Math.min(1, dc.b * dbrightness);
    digitSizes[i] = edgeCyan ? 0.08 : 0.04;
  }
}

// Generate the sphere once
for (let i = 0; i < COUNT; i++) {
  // --- SPHERE TARGET ---
  let u = Math.random();
  let v = Math.random();
  let theta = 2 * Math.PI * u;
  let phi = Math.acos(2 * v - 1);

  let rBase = 1.3 + Math.random() * 0.4;
  let xBase = rBase * Math.sin(phi) * Math.cos(theta);
  let yBase = rBase * Math.sin(phi) * Math.sin(theta);
  let zBase = rBase * Math.cos(phi);

  let n = noise(xBase, yBase, zBase);
  let scatteredRadius = rBase + n * 0.5;

  let sx = scatteredRadius * Math.sin(phi) * Math.cos(theta);
  let sy = scatteredRadius * Math.sin(phi) * Math.sin(theta) * 0.85;
  let sz = scatteredRadius * Math.cos(phi) * 0.7;

  spherePos[i * 3]     = sx;
  spherePos[i * 3 + 1] = sy;
  spherePos[i * 3 + 2] = sz;

  let isCyan = Math.random() > 0.95;
  let isPurple = Math.random() > 0.85 && !isCyan;
  let c = isCyan ? colorAccent : (isPurple ? colorTertiary : colorPrimary);
  let brightness = isCyan ? 2.0 : (Math.random() > 0.8 ? 1.5 : 0.9);

  sphereColors[i * 3]     = Math.min(1, c.r * brightness);
  sphereColors[i * 3 + 1] = Math.min(1, c.g * brightness);
  sphereColors[i * 3 + 2] = Math.min(1, c.b * brightness);
  sphereSizes[i] = isCyan ? 0.06 : (Math.random() > 0.8 ? 0.05 : 0.02);

  // Set initial state to sphere
  positions[i * 3] = spherePos[i * 3];
  positions[i * 3 + 1] = spherePos[i * 3 + 1];
  positions[i * 3 + 2] = spherePos[i * 3 + 2];
  colors[i * 3] = sphereColors[i * 3];
  colors[i * 3 + 1] = sphereColors[i * 3 + 1];
  colors[i * 3 + 2] = sphereColors[i * 3 + 2];
  sizes[i] = sphereSizes[i];
}

// Start by picking a random first digit
let currentDigit = Math.floor(Math.random() * 10);
generateDigitTarget(currentDigit);

const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
geo.setAttribute('color',    new THREE.BufferAttribute(colors, 3));
geo.setAttribute('size',     new THREE.BufferAttribute(sizes, 1));

// Square particle
const canvas = document.createElement('canvas');
canvas.width = 16; canvas.height = 16;
const ctx = canvas.getContext('2d');
ctx.fillStyle = "white";
ctx.fillRect(0, 0, 16, 16);
const texture = new THREE.CanvasTexture(canvas);

const vertexShader = 'attribute float size; varying vec3 vColor; void main() { vColor = color; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * (300.0 / -mvPosition.z); gl_Position = projectionMatrix * mvPosition; }';
const fragmentShader = 'uniform sampler2D pointTexture; varying vec3 vColor; void main() { gl_FragColor = vec4(vColor, 1.0) * texture2D(pointTexture, gl_PointCoord); }';

const mat = new THREE.ShaderMaterial({
  uniforms: { pointTexture: { value: texture } },
  vertexShader: vertexShader,
  fragmentShader: fragmentShader,
  blending: THREE.AdditiveBlending,
  depthTest: false,
  transparent: true,
  vertexColors: true
});

const sphereObj = new THREE.Points(geo, mat);
sphereObj.rotation.z = -0.2;
sphereObj.rotation.x = 0.4;
scene.add(sphereObj);

// Touch interaction
let targetX = 0, targetY = 0;
document.addEventListener('touchmove', (e) => {
  const touch = e.touches[0];
  targetX = ((touch.clientX / W) - 0.5) * 2.5;
  targetY = -((touch.clientY / H) - 0.5) * 2.5;
}, { passive: true });
document.addEventListener('touchend', () => { targetX = 0; targetY = 0; }, { passive: true });

let currentX = 0, currentY = 0;
let baseRotationY = 0;
let baseRotationX = 0.4;
let startTime = Date.now();

// Track loop state
let lastLoopIndex = 0;

// Easing function
function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

function animate() {
  requestAnimationFrame(animate);

  let elapsed = (Date.now() - startTime) / 1000;

  // Animation timeline (total 10 seconds loop)
  // 0-2s: Sphere
  // 2-4s: Morph to digit
  // 4-7s: Hold digit
  // 7-9s: Morph to Sphere
  // 9-10s: Hold Sphere
  let loopTime = elapsed % 10.0;
  let currentLoopIndex = Math.floor(elapsed / 10.0);

  // When a new loop rolls over (i.e. we're fully in sphere mode from 9-10 then into 0 of next), generate a new digit!
  if (currentLoopIndex > lastLoopIndex && loopTime < 1.0) {
    lastLoopIndex = currentLoopIndex;
    let nextDigit;
    do { nextDigit = Math.floor(Math.random() * 10); } while (nextDigit === currentDigit);
    currentDigit = nextDigit;
    generateDigitTarget(currentDigit);
  }

  let morphFactor = 0;
  if (loopTime < 2.0) {
    morphFactor = 0;
  } else if (loopTime < 4.0) {
    morphFactor = easeInOutCubic((loopTime - 2.0) / 2.0);
  } else if (loopTime < 7.0) {
    morphFactor = 1;
  } else if (loopTime < 9.0) {
    morphFactor = 1.0 - easeInOutCubic((loopTime - 7.0) / 2.0);
  } else {
    morphFactor = 0;
  }

  // Interpolate positions, colors, sizes
  const posObj = geo.attributes.position.array;
  const colObj = geo.attributes.color.array;
  const sizeObj = geo.attributes.size.array;

  for(let i=0; i<COUNT; i++) {
    // Slight noise oscillation per particle to keep them "alive"
    let aliveX = Math.sin(elapsed * 2.0 + i) * 0.02;
    let aliveY = Math.cos(elapsed * 2.0 + i) * 0.02;

    posObj[i*3] = spherePos[i*3]*(1-morphFactor) + digitPos[i*3]*morphFactor + aliveX;
    posObj[i*3+1] = spherePos[i*3+1]*(1-morphFactor) + digitPos[i*3+1]*morphFactor + aliveY;
    posObj[i*3+2] = spherePos[i*3+2]*(1-morphFactor) + digitPos[i*3+2]*morphFactor;

    colObj[i*3] = sphereColors[i*3]*(1-morphFactor) + digitColors[i*3]*morphFactor;
    colObj[i*3+1] = sphereColors[i*3+1]*(1-morphFactor) + digitColors[i*3+1]*morphFactor;
    colObj[i*3+2] = sphereColors[i*3+2]*(1-morphFactor) + digitColors[i*3+2]*morphFactor;

    sizeObj[i] = sphereSizes[i]*(1-morphFactor) + digitSizes[i]*morphFactor;
  }

  geo.attributes.position.needsUpdate = true;
  geo.attributes.color.needsUpdate = true;
  geo.attributes.size.needsUpdate = true;

  currentX += (targetX - currentX) * 0.05;
  currentY += (targetY - currentY) * 0.05;

  baseRotationY += 0.003;
  // Reduce wobble when it's a digit so it's readable
  let currentWobble = 0.0005 * (1 - morphFactor) + 0.0001 * morphFactor;
  baseRotationX += Math.sin(elapsed * 0.5) * currentWobble;

  // Also stop Y rotation when displaying the digit to keep it facing the user
  sphereObj.rotation.y = baseRotationY*(1-morphFactor) + currentX;
  sphereObj.rotation.x = baseRotationX*(1-morphFactor) + currentY;

  renderer.render(scene, camera);
}
animate();
</script>
</body>
</html>`;


const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const PremiumActionCard = ({ onPress, icon, title }) => {
  const scale = useRef(new Animated.Value(1)).current;
  const glowOpacity = useRef(new Animated.Value(0)).current;

  const handlePressIn = () => {
    Animated.parallel([
      Animated.spring(scale, { toValue: 0.96, useNativeDriver: true }),
      Animated.timing(glowOpacity, { toValue: 1, duration: 150, useNativeDriver: true })
    ]).start();
  };

  const handlePressOut = () => {
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, useNativeDriver: true }),
      Animated.timing(glowOpacity, { toValue: 0, duration: 250, useNativeDriver: true })
    ]).start();
  };

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[styles.gridCard, { transform: [{ scale }] }]}
    >
      <Animated.View style={[StyleSheet.absoluteFillObject, styles.glowLayer, { opacity: glowOpacity }]} pointerEvents="none" />
      <LinearGradient colors={['rgba(255,255,255,0.9)', 'rgba(240,240,245,0.5)']} style={[StyleSheet.absoluteFillObject, { borderRadius: 24 }]} />

      <View style={styles.gridIconWrap}>
        <Ionicons name={icon} size={22} color="#333" />
      </View>
      <Text style={styles.gridCardLabel}>{title}</Text>
    </AnimatedPressable>
  );
};

const AnimatedBorderCard = ({ onPress, icon, title }) => {
  const scale = useRef(new Animated.Value(1)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.timing(rotateAnim, {
        toValue: 1,
        duration: 3500,
        easing: Easing.linear,
        useNativeDriver: true
      })
    ).start();
  }, [rotateAnim]);

  const handlePressIn = () => { Animated.spring(scale, { toValue: 0.96, useNativeDriver: true }).start(); };
  const handlePressOut = () => { Animated.spring(scale, { toValue: 1, useNativeDriver: true }).start(); };

  const rotate = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg']
  });

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[styles.gridCard, { padding: 0, transform: [{ scale }], overflow: 'hidden', backgroundColor: 'transparent', borderWidth: 0 }]}
    >
      {/* Spinning border */}
      <Animated.View style={[StyleSheet.absoluteFillObject, { width: '150%', height: '150%', top: '-25%', left: '-25%', transform: [{ rotate }] }]} pointerEvents="none">
         <LinearGradient colors={['#00FFFF', '#1B3BFF', 'transparent', '#9D4EDD']} start={{x:0, y:0}} end={{x:1, y:1}} style={StyleSheet.absoluteFillObject} />
      </Animated.View>

      {/* Inner card */}
      <View style={[StyleSheet.absoluteFillObject, { margin: 2, borderRadius: 22, backgroundColor: 'white', padding: 20, justifyContent: 'space-between' }]} pointerEvents="none">
        <LinearGradient colors={['rgba(255,255,255,0.9)', 'rgba(250,250,255,0.7)']} style={[StyleSheet.absoluteFillObject, { borderRadius: 22 }]} />
        <View style={styles.gridIconWrap}>
          <Ionicons name={icon} size={22} color="#333" />
        </View>
        <Text style={styles.gridCardLabel}>{title}</Text>
      </View>
    </AnimatedPressable>
  );
};

export default function App() {
  const [fontsLoaded] = useFonts({
    'BitcountPropDouble_400Regular': require('@expo-google-fonts/bitcount-prop-double/400Regular/BitcountPropDouble_400Regular.ttf'),
  });
  const [imageUri, setImageUri] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState('menu'); // 'menu', 'draw', 'preview'
  const [source, setSource] = useState(null); // 'camera', 'gallery', 'draw'
  const signatureRef = useRef();

  // Must be after ALL hooks — Rules of Hooks
  if (!fontsLoaded) return null;

  const pickImage = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 1,
    });
    if (!result.canceled) {
      setImageUri(result.assets[0].uri);
      setSource('gallery');
      setMode('preview');
      setPrediction(null);
    }
  };

  const takePhoto = async () => {
    const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
    if (permissionResult.granted === false) {
      alert("Camera access is required!");
      return;
    }
    let result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      quality: 1,
    });
    if (!result.canceled) {
      setImageUri(result.assets[0].uri);
      setSource('camera');
      setMode('preview');
      setPrediction(null);
    }
  };

  const handleSignature = (signature) => {
    setImageUri(signature);
    setSource('draw');
    setMode('preview');
    setPrediction(null);
  };

  const handleStartOver = () => {
    setPrediction(null);
    if (source === 'camera') takePhoto();
    else if (source === 'gallery') pickImage();
    else if (source === 'draw') setMode('draw');
    else setMode('menu');
  };

  const uploadImage = async () => {
    if (!imageUri) return;
    setLoading(true);
    setPrediction(null);

    try {
      let formData = new FormData();
      if (imageUri.startsWith('data:image')) {
        // React Native FormData accepts base64 URIs directly if we format the object correctly
        formData.append('file', {
            uri: imageUri,
            name: 'drawing.png',
            type: 'image/png'
        });
      } else {
        let localUri = imageUri;
        let filename = localUri.split('/').pop();
        let match = /\.(\w+)$/.exec(filename);
        let type = match ? `image/${match[1]}` : `image`;
        formData.append('file', { uri: localUri, name: filename, type });
      }

      console.log(`Sending request to ${API_URL}`);
      const response = await fetch(API_URL, {
        method: 'POST',
        body: formData,
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const result = await response.json();
      if (result.prediction !== undefined) {
        setPrediction(result);
      } else {
        alert("Server Error: " + (result.error || "Unknown error"));
      }
    } catch (error) {
      alert("Network request failed. " + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />

      {/* HEADER - only show on non-menu modes, menu has its own header */}
      {mode !== 'menu' && (
        <View style={styles.headerRow}>
          <TouchableOpacity style={styles.backArrow} onPress={() => { setMode('menu'); setPrediction(null); }}>
            <Ionicons name="chevron-back" size={24} color="#333" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {mode === 'draw' ? 'Draw a Number' : 'Analyze Image'}
          </Text>
          <View style={{width: 24}} />
        </View>
      )}

      {/* MENU MODE */}
      {mode === 'menu' && (
        <View style={[styles.menuContainer, { paddingHorizontal: 20 }]}>
          {/* App name centered */}
          <Text style={styles.appName}>JUST DIGITS</Text>

          {/* Large greeting */}
          <Text style={styles.menuGreetingBig}>Welcome,{"\n"}I'm Just Digits</Text>
          <Text style={styles.menuSubtitle}>And I recognize handwritten digits instantly.</Text>

          {/* Galaxy particle visual */}
          <View style={styles.orbContainer}>
            <WebView
              style={styles.galaxyWebView}
              scrollEnabled={false}
              source={{ html: GALAXY_HTML }}
              javaScriptEnabled
              backgroundColor="transparent"
              originWhitelist={['*']}
            />
          </View>

          {/* 2x2 Grid of action cards */}
          <View style={styles.gridRow}>
            <PremiumActionCard onPress={takePhoto} icon="camera-outline" title={"Camera\nScan"} />
            <PremiumActionCard onPress={pickImage} icon="images-outline" title={"Upload\nImage"} />
          </View>

          <View style={[styles.gridRow, { marginTop: 14 }]}>
            <AnimatedBorderCard onPress={() => setMode('draw')} icon="create-outline" title={"Draw\nDigit"} />
            {/* spacer so card doesn't stretch and has exact same width as the top row cards */}
            <View style={{ flex: 1 }} />
          </View>

          {/* Dynamic Spacer to push everything up and away from bottom edge */}
          <View style={{ flex: 1, minHeight: 20 }} />

        </View>
      )}

      {/* DRAW, PREVIEW, RESULTS - Scrollable */}
      {mode !== 'menu' && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* --- DRAW MODE --- */}
          {mode === 'draw' && (
            <View style={styles.canvasContainer}>
              <View style={styles.scannerOutline}>
                <View style={styles.signatureBox}>
                  <SignatureScreen
                    ref={signatureRef}
                    onOK={handleSignature}
                    onEmpty={() => alert("Please draw a digit first.")}
                    descriptionText=""
                    clearText="Clear"
                    confirmText="Predict"
                    webStyle={`.m-signature-pad {box-shadow: none; border: none; }
                              .m-signature-pad--body {border: none; border-radius: 24px;}
                              .m-signature-pad--footer {display: none; margin: 0px;}`}
                  />
                </View>
              </View>
              <Text style={styles.helperText}>Draw a digit inside the box</Text>

              <View style={styles.buttonRow}>
                <TouchableOpacity style={styles.secondaryBtn} onPress={() => signatureRef.current.clearSignature()}>
                  <Text style={styles.secondaryBtnText}>Clear</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.primaryBtn} onPress={() => signatureRef.current.readSignature()}>
                  <Text style={styles.primaryBtnText}>Predict</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* --- PREVIEW AND RESULTS MODE --- */}
          {mode === 'preview' && (
            <View style={styles.previewContainer}>
              <View style={styles.imageCard}>
                <Image source={{ uri: imageUri }} style={styles.image} resizeMode="cover" />
                {/* Scanner UI Overlay effect */}
                <View style={styles.scannerCornerTL} />
                <View style={styles.scannerCornerTR} />
                <View style={styles.scannerCornerBL} />
                <View style={styles.scannerCornerBR} />
              </View>

              {loading ? (
                <View style={styles.loadingBox}>
                  <ActivityIndicator size="large" color="#7B5CF5" />
                  <Text style={{ marginTop: 10, color: '#666', fontWeight: '500' }}>Analyzing...</Text>
                </View>
              ) : prediction ? (
                <View style={styles.resultsArea}>
                  {/* Big Gradient Arch for Main Stat */}
                  <LinearGradient colors={['#7CDA7A', '#DCD4FB']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.archGradient}>
                    <Text style={styles.archLabel}>Identified Digit</Text>
                    <Text style={styles.archNumber}>{prediction.prediction}</Text>
                    <Text style={styles.archSub}>Not satisfied? Start over!</Text>
                  </LinearGradient>

                  <View style={styles.insightsHeader}>
                    <Text style={styles.sectionTitle}>Insights</Text>
                    <Text style={styles.seeAllText}>Details</Text>
                  </View>

                  {/* Insight Cards */}
                  <View style={styles.insightCard}>
                    <View style={[styles.dot, { backgroundColor: '#7B5CF5' }]} />
                    <Text style={styles.insightText}>
                      The model says this is a <Text style={{ fontWeight: 'bold' }}>'{prediction.prediction}'</Text> with <Text style={{ fontWeight: 'bold' }}>{prediction.confidence}</Text> confidence.
                    </Text>
                  </View>

                  <View style={styles.actionBottom}>
                    <TouchableOpacity style={styles.secondaryBtnBig} onPress={handleStartOver}>
                      <Text style={styles.secondaryBtnText}>Start Over</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <View style={styles.actionBottom}>
                  <Text style={styles.helperText}>Place the handwritten digit in the boundaries to get the best results.</Text>
                  <TouchableOpacity style={styles.primaryBtnBig} onPress={uploadImage}>
                    <Text style={styles.primaryBtnText}>Run Prediction</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.secondaryBtnBig, { marginTop: 15 }]} onPress={handleStartOver}>
                    <Text style={styles.secondaryBtnText}>Start Over</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F4F3F0', // near-white matching mockup
    paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight : 0,
  },
  menuScreen: {
    flex: 1,
    paddingHorizontal: 20,
    paddingBottom: 60, // Guarantee space at the bottom
  },
  drawScreen: {
    flex: 1,
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 16,
  },
  backArrow: {
    padding: 5,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#2A2A2A',
  },
  menuContainer: {
    flex: 1,
    paddingHorizontal: 4,
    paddingTop: 8,
    paddingBottom: 20, // Extra inner spacing
  },
  menuSubtitle: {
    fontSize: 14,
    color: '#888',
    lineHeight: 22,
    marginTop: 10,
    marginBottom: 20, // Reduced from 32 to give more vertical space
  },
  /* Orb / blob */
  orbContainer: {
    alignSelf: 'center',
    width: 250, // Reduced from 280 to save vertical height and fit everything
    height: 250,
    marginBottom: 20,
    marginTop: -10,
  },
  galaxyWebView: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  /* 2x2 Grid */
  gridRow: {
    flexDirection: 'row',
    gap: 14,
  },
  gridCard: {
    flex: 1,
    backgroundColor: 'white',
    borderRadius: 24,
    padding: 20,
    shadowColor: '#BBB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 3,
    height: 140, // Strict height so they don't squash each other
    justifyContent: 'space-between',
  },
  glowLayer: {
    borderRadius: 24,
    backgroundColor: 'rgba(0, 255, 255, 0.05)',
    shadowColor: '#00FFFF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
    elevation: 10,
  },
  gridCardDark: {
    backgroundColor: '#1A1A1A',
  },
  gridIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F2F2F2',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  gridCardLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1A1A1A',
    lineHeight: 22,
  },
  /* New menu header */
  menuHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 24,
    paddingHorizontal: 4,
    paddingTop: 8,
  },
  menuIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EEEBE4',
    justifyContent: 'center',
    alignItems: 'center',
  },
  appName: {
    textAlign: 'center',
    fontSize: 22,
    fontFamily: 'BitcountPropDouble_400Regular',
    color: '#333',
    letterSpacing: 2,
    marginBottom: 20,
  },
  menuGreetingSmall: {
    fontSize: 12,
    fontWeight: '700',
    color: '#999',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  menuGreetingBig: {
    fontSize: 26,
    fontWeight: '800',
    color: '#1A1A1A',
    lineHeight: 34,
  },
  /* Pill chips */
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 26,
  },
  pill: {
    backgroundColor: 'white',
    borderRadius: 100,
    paddingHorizontal: 16,
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  pillText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  /* Hero background panel — extends behind status bar */
  heroBg: {
    paddingTop: 24,
    paddingHorizontal: 20,
    paddingBottom: 0,
    marginHorizontal: -20, // break out of scroll padding
    marginTop: -(Platform.OS === 'android' ? RNStatusBar.currentHeight || 24 : 24),
    paddingTop: (Platform.OS === 'android' ? RNStatusBar.currentHeight || 24 : 24) + 24,
  },
  heroCardHeader: {
    marginBottom: 20,
  },
  waveGradient: {
    height: 100,
    borderTopLeftRadius: 70,
    borderTopRightRadius: 30,
  },
  /* Cards sheet that overlaps the gradient */
  cardsSheet: {
    backgroundColor: 'white',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    marginTop: -32,
    marginHorizontal: -20,
    paddingTop: 24,
    paddingHorizontal: 22,
    paddingBottom: 32,
    shadowColor: '#B59A8A',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  heroTitle: {
    color: 'white',
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 5,
  },
  heroSubtitle: {
    color: 'white',
    fontSize: 14,
    opacity: 0.95,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.2)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2A2A2A',
    marginBottom: 15,
  },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    padding: 16,
    borderRadius: 20,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 1,
  },
  /* Premium feature card */
  premiumCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F7F7F8',
    padding: 16,
    borderRadius: 20,
    marginBottom: 12,
    shadowColor: '#999',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 2,
  },
  premiumIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  chevronBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#EBEBEB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconWrapper: {
    width: 50,
    height: 50,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  actionCardText: {
    flex: 1,
  },
  actionCardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#2A2A2A',
    marginBottom: 2,
  },
  actionCardSubtitle: {
    fontSize: 13,
    color: '#8A8A8A',
  },

  /* Canvas Screen */
  canvasContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  scannerOutline: {
    backgroundColor: '#B5AEF1',
    padding: 25,
    borderRadius: 32,
    width: '100%',
    alignItems: 'center',
    shadowColor: '#9D95E3',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
    marginBottom: 20,
  },
  signatureBox: {
    width: '100%',
    height: 320,
    backgroundColor: 'white',
    borderRadius: 16,
    overflow: 'hidden',
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    marginTop: 20,
  },
  primaryBtn: {
    backgroundColor: '#2A2A2A',
    paddingVertical: 16,
    borderRadius: 100, // Pill shape
    alignItems: 'center',
    flex: 2,
    marginLeft: 10,
  },
  secondaryBtn: {
    backgroundColor: '#E5E2DA',
    paddingVertical: 16,
    borderRadius: 100,
    alignItems: 'center',
    flex: 1,
  },
  primaryBtnText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 16,
  },
  secondaryBtnText: {
    color: '#555',
    fontWeight: 'bold',
    fontSize: 16,
  },

  /* Preview / Results Screen */
  previewContainer: {
    width: '100%',
    alignItems: 'center',
    marginTop: 10,
  },
  imageCard: {
    width: '100%',
    height: 350,
    backgroundColor: '#B5AEF1',
    borderRadius: 32,
    padding: 10, // Create a border effect
    position: 'relative',
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
    borderRadius: 24,
  },
  scannerCornerTL: { position: 'absolute', top: 30, left: 30, width: 30, height: 30, borderTopWidth: 3, borderLeftWidth: 3, borderColor: '#4C4280', borderTopLeftRadius: 12 },
  scannerCornerTR: { position: 'absolute', top: 30, right: 30, width: 30, height: 30, borderTopWidth: 3, borderRightWidth: 3, borderColor: '#4C4280', borderTopRightRadius: 12 },
  scannerCornerBL: { position: 'absolute', bottom: 30, left: 30, width: 30, height: 30, borderBottomWidth: 3, borderLeftWidth: 3, borderColor: '#4C4280', borderBottomLeftRadius: 12 },
  scannerCornerBR: { position: 'absolute', bottom: 30, right: 30, width: 30, height: 30, borderBottomWidth: 3, borderRightWidth: 3, borderColor: '#4C4280', borderBottomRightRadius: 12 },

  actionBottom: {
    width: '100%',
    alignItems: 'center',
    marginTop: 30,
  },
  helperText: {
    color: '#8A8A8A',
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 25,
    paddingHorizontal: 20,
  },
  primaryBtnBig: {
    backgroundColor: '#2A2A2A',
    width: '100%',
    paddingVertical: 18,
    borderRadius: 100,
    alignItems: 'center',
  },
  secondaryBtnBig: {
    backgroundColor: '#E5E2DA',
    width: '100%',
    paddingVertical: 18,
    borderRadius: 100,
    alignItems: 'center',
  },

  /* Results Box / Insights */
  resultsArea: {
    width: '100%',
    marginTop: 30,
  },
  archGradient: {
    width: '100%',
    paddingVertical: 40,
    borderRadius: 32,
    alignItems: 'center',
    marginBottom: 25,
  },
  archLabel: {
    color: 'white',
    fontSize: 18,
    fontWeight: '600',
    opacity: 0.9,
  },
  archNumber: {
    color: 'white',
    fontSize: 80,
    fontWeight: '800',
    lineHeight: 85,
  },
  archSub: {
    color: 'white',
    fontSize: 15,
    opacity: 0.8,
    marginTop: 5,
  },
  insightsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 10,
  },
  seeAllText: {
    color: '#4DAA4B',
    fontWeight: 'bold',
    fontSize: 14,
  },
  insightCard: {
    backgroundColor: '#EAE7E0',
    padding: 20,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 15,
  },
  insightText: {
    color: '#4A4A4A',
    fontSize: 15,
    flex: 1,
    lineHeight: 22,
  },
  loadingBox: {
    marginTop: 50,
    alignItems: 'center',
  }
});