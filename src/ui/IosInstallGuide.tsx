import { PlusIcon, ShareIcon } from './icons'

export function IosInstallSteps() {
  return (
    <ol className="grid gap-2">
      <Step n={1} icon={<ShareIcon />}>
        No Safari, abra o menu <b>Compartilhar</b>.
      </Step>
      <Step n={2} icon={<PlusIcon />}>
        Role e toque em <b>Adicionar à Tela de Início</b>.
      </Step>
      <Step n={3} icon={<span className="font-display text-sm font-bold">OK</span>}>
        Ative <b>Abrir como App da Web</b> se a opção aparecer e toque em <b>Adicionar</b>.
      </Step>
    </ol>
  )
}

function Step({ n, icon, children }: { n: number; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3.5 rounded-btn border border-line bg-card p-3.5 text-[14.5px] leading-snug">
      <span className="w-4 font-display text-lg font-semibold text-ember">{n}</span>
      <span className="brand-tile grid h-9 w-9 flex-none place-items-center bg-paper-2 text-[#0A84FF]">{icon}</span>
      <span>{children}</span>
    </li>
  )
}

