import { type ImgHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export function Logo({
  className,
  alt = 'Zivic Nexus',
  ...props
}: ImgHTMLAttributes<HTMLImageElement>) {
  return (
    <img
      src='/logo2.png'
      alt={alt}
      className={cn('h-7 w-auto object-contain', className)}
      {...props}
    />
  )
}
