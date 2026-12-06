export type EnvironmentId = 'ocean' | 'river' | 'lake'

export const environments = {
  ocean: { label: 'Ocean', visibility: 85, current: 35, waterColor: 0x0a4153, skyLight: 0xa9e7f5, fillLight: 0x398ba4, sandHue: .105, sandSaturation: .24, sandLightness: .39, ph: 8.05, temperature: 26.2, oxygen: 7.4, turbidity: 1.5, litterSeed: null },
  river: { label: 'River', visibility: 55, current: 75, waterColor: 0x344b39, skyLight: 0xc1d8ac, fillLight: 0x758a49, sandHue: .085, sandSaturation: .32, sandLightness: .34, ph: 7.2, temperature: 24.6, oxygen: 8.3, turbidity: 4.0, litterSeed: 38591 },
  lake: { label: 'Lake', visibility: 75, current: 15, waterColor: 0x235749, skyLight: 0xb9e3cd, fillLight: 0x509a7e, sandHue: .13, sandSaturation: .28, sandLightness: .32, ph: 7.6, temperature: 23.8, oxygen: 7.9, turbidity: 2.5, litterSeed: 70213 },
} as const

export const environmentIds: readonly EnvironmentId[] = ['ocean', 'river', 'lake']
