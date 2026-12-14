import { DataTexture, EquirectangularReflectionMapping, HalfFloatType, RGBAFormat, DataUtils } from 'three'

// Linear HDR panorama. Three prefilters this source once per WebGL context.
// Broad ceiling panel, upright strip and rear softbox, with dark negative fill.
let studio
export function studioMap() {
  if (studio) return studio
  const width = 512, height = width / 2
  const pixels = new Uint16Array(width * height * 4)
  const one = DataUtils.toHalfFloat(1)
  for (let y = 0; y < height; y++) {
    const v = (y + .5) / height
    for (let x = 0; x < width; x++) {
      const u = (x + .5) / width
      let light = .13 + .46 * v + .24 * Math.max(0, 1 - v * 3)
      if (v > .69 && v < .9 && u > .53 && u < .97) light += 5
      if (v > .36 && v < .73 && u > .54 && u < .61) light += 3.6
      if (v > .44 && v < .72 && u > .12 && u < .32) light += 2.8
      const i = (y * width + x) * 4
      pixels.fill(DataUtils.toHalfFloat(light), i, i + 3)
      pixels[i + 3] = one
    }
  }
  studio = new DataTexture(pixels, width, height, RGBAFormat, HalfFloatType)
  studio.mapping = EquirectangularReflectionMapping
  studio.needsUpdate = true
  return studio
}

// Keep packed metal/roughness maps intact. Values on mapped materials
// multiply the authored channels, including the multi-surface palettes.
const profiles = {
  gpu: { fill: .94, dpr: 1.5, surfaces: {
    'Material.003': { roughness: .32 },
    PaletteMaterial002: { clearcoat: .32, clearcoatRoughness: .28 },
  } },
  motherboard: { fill: .92, surfaces: {
    VRM_Heatsinktop: { roughness: .37 },
    VRM_Side: { roughness: .44 },
    IO_Heatsink_botton: { roughness: .46 },
    Board: { roughness: .62 },
    ROG_GLow: { emissiveIntensity: 1.6 },
    chipset_glow: { emissiveIntensity: 1.8 },
  } },
  cpu: { fill: .86, surfaces: {
    text: { metalness: .88, roughness: .4 },
    'Material.001': { roughness: .68 },
  } },
  almacenamiento: { fill: .91, surfaces: {
    'Material.002': { metalness: .72, roughness: .52 },
    'Material.003': { roughness: .36 },
    'Material.004': { roughness: .38 },
  } },
  fuentedepoder: { fill: .94, surfaces: {
    PaletteMaterial001: { roughness: .92 },
  } },
  cooling: { fill: .93, exposure: .57, surfaces: {
    'Scene_-_Root': { metalness: .78, roughness: .43 },
    'Material.009': { roughness: .39 },
    Color: { metalness: .16, roughness: .36 },
  } },
  perifericos: { fill: .93, exposure: .82, surfaces: {
    'Keyboard.002': { roughness: .64 },
    'Keyboard.003': { roughness: .62 },
    PaletteMaterial003: { emissiveIntensity: 1.4 },
  } },
  redes: { fill: .91, exposure: .72, surfaces: {
    Black: { metalness: .04, roughness: .23 },
    BlackPlastic: { roughness: .55 },
    Copper: { roughness: .31 },
    Metal: { metalness: .83, roughness: .4 },
    OrangePlastic: { roughness: .32 },
  } },
}

export function studioProfile(url) {
  return profiles[url.split('/').pop().split('.')[0]] ?? { fill: .9, surfaces: {} }
}
