import { clsx } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// Teach tailwind-merge our custom scales so `text-13` (size) and `text-ink` (colour) never cancel each other.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: ['2xs', '13'] }],
      'font-family': [{ font: ['body', 'display', 'mono'] }],
      shadow: [{ shadow: ['xs', 'card', 'raised', 'menu', 'sheet'] }],
    },
  },
})

export const cn = (...inputs) => twMerge(clsx(inputs))
