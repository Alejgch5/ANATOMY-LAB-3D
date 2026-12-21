/**
 * Ganchos de pnpm para el monorepositorio de ANATOMY LAB 3D.
 *
 * React Three Fiber declara como dependencias opcionales («peer») las piezas de su versión
 * para React Native (expo, expo-asset, expo-file-system, expo-gl y react-native). Desde que
 * la app móvil (apps/mobile) trae Expo al monorepositorio, pnpm las enlazaría también en la
 * web, y la instalación filtrada del contenedor web (pnpm install --filter @anatomy-lab/web...)
 * descargaría Expo y React Native sin usarlos: la web usa React Three Fiber solo en el
 * navegador y la app móvil no usa React Three Fiber (ADR 0041).
 */
const R3F_NATIVE_PEERS = ['expo', 'expo-asset', 'expo-file-system', 'expo-gl', 'react-native'];

function readPackage(pkg) {
  if (pkg.name === '@react-three/fiber') {
    for (const name of R3F_NATIVE_PEERS) {
      if (pkg.peerDependencies) delete pkg.peerDependencies[name];
      if (pkg.peerDependenciesMeta) delete pkg.peerDependenciesMeta[name];
    }
  }
  return pkg;
}

module.exports = { hooks: { readPackage } };
