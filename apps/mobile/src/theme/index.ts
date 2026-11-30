export const colors = {
  ink: '#141414',
  paper: '#EEEEEB',
  surface: '#FAFAF7',
  steel: '#DFDFDA',
  lime: '#CAFA0B',
  limeSoft: '#E8F0BC',
  violet: '#5429D1',
  violetSoft: '#E5DBFA',
  muted: '#50504D',
  border: '#BEBEB7',
  success: '#2F4B15',
  warning: '#765224',
  danger: '#A52B28',
} as const;

export const blocks = {
  outline: { borderWidth: 2, borderColor: colors.ink },
  radius: 3,
  shadow: `3px 4px 0 ${colors.ink}`,
} as const;

export const fonts = {
  display: 'SaloDisplay',
  wordmark: 'SaloWordmark',
  body: 'SaloBody',
  medium: 'SaloMedium',
  bold: 'SaloBold',
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
