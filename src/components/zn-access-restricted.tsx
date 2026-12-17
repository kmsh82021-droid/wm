import { ExternalLink, Lock } from 'lucide-react'

export function ZnAccessRestricted() {
  return (
    <div className='flex min-h-svh items-center justify-center bg-gradient-to-br from-orange-50 via-white to-amber-50 p-6 text-slate-900 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 dark:text-slate-100'>
      <div className='w-full max-w-md rounded-2xl border border-orange-500/25 bg-white/95 p-7 text-center shadow-xl dark:bg-slate-900/95 space-y-4'>
        <img
          src='/logo2.png'
          alt='Zivic Nexus'
          className='mx-auto h-11 w-auto object-contain'
        />
        <div className='mx-auto inline-flex items-center gap-1.5 rounded-full bg-orange-500/10 px-3 py-1 text-[11px] font-bold text-orange-600 dark:text-orange-400'>
          <Lock className='h-3.5 w-3.5' />
          <span>Zivic Nexus Protected Workspace</span>
        </div>
        <h1 className='text-lg font-bold tracking-tight'>
          Access Restricted — Open Inside Zivic Nexus
        </h1>
        <p className='text-xs leading-relaxed text-slate-500 dark:text-slate-400'>
          This Waste Management Live Portal uses your primary Zivic Nexus
          account automatically and cannot be opened directly in a browser.
          Please open it from your accepted inquiry on Zivic Nexus.
        </p>
        <a
          href='https://zivicnexus.com/inquiries'
          className='inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-red-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-orange-500/25 transition hover:from-orange-600 hover:to-red-700'
        >
          <span>Open Zivic Nexus</span>
          <ExternalLink className='h-3.5 w-3.5' />
        </a>
      </div>
    </div>
  )
}
