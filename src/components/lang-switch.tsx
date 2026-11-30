import { Languages } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useLangStore } from '@/lib/i18n'

export function LangSwitch() {
  const { lang, toggleLang } = useLangStore()

  return (
    <Button
      variant='outline'
      size='sm'
      onClick={toggleLang}
      className='h-8 gap-1.5 px-2.5 text-xs font-semibold'
      title='Switch English / Hindi'
    >
      <Languages className='h-3.5 w-3.5' />
      <span>{lang === 'en' ? 'EN | हिं' : 'हिं | EN'}</span>
    </Button>
  )
}
