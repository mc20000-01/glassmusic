tailwind.config = {
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      colors: {
        sand: {
          canvas: '#000000',
          surface: '#0c0c0e',
          hover: '#141418',
          elevated: '#18181d',
          pill: '#1c1c22',
          border: '#1b1b20',
          borderHover: '#2e2e38',
          text: '#ffffff',
          secondary: '#8e8e98',
          muted: '#585862',
          /* Custom Coolors Palette */
          indigo: '#2e294e',
          mauve: '#8f7392',
          petal: '#efbcd5',
          orchid: '#d7aace',
          lilac: '#be97c6',
          lavender: '#a27cc4',
          purple: '#8661c1',
          grape: '#695a94',
          charcoal: '#4b5267',
          magenta: '#c22887',
          /* Harmonic Channel-Shifted Extensions */
          mint: '#bcefd5',
          sky: '#bcd5ef',
          butter: '#efdfbc',
        }
      }
    }
  }
};
