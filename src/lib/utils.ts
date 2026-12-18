import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function cleanHtmlEntities(html: string): string {
  if (!html) return ''
  let result = html
  let prev = ''
  while (prev !== result) {
    prev = result
    result = result
      .replace(/&amp;amp;/g, '&amp;')
      .replace(/&amp;lt;/g, '&lt;')
      .replace(/&amp;gt;/g, '&gt;')
      .replace(/&amp;quot;/g, '&quot;')
      .replace(/&amp;apos;/g, '&apos;')
      .replace(/&amp;nbsp;/g, '&nbsp;')
      .replace(/&amp;bull;/g, '&bull;')
      .replace(/&amp;mdash;/g, '&mdash;')
      .replace(/&amp;ndash;/g, '&ndash;')
      .replace(/&amp;#(\d+);/g, '&#$1;')
      .replace(/&amp;#x([0-9a-fA-F]+);/g, '&#x$1;')
  }
  return result
}
