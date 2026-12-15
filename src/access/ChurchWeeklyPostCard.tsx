import type { ChurchWeeklyPost } from './group'

export function ChurchWeeklyPostCard({ post }: { post: ChurchWeeklyPost }) {
  return (
    <section className="mx-5 mb-3 rounded-card border border-gold/40 bg-[#FBF4E2] p-4 shadow-card" data-testid="publicacao-semana-grupo">
      {post.mensagem && (
        <>
          <h3 className="eyebrow">Mensagem da semana</h3>
          <p className="mt-2 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-ink-2">{post.mensagem}</p>
        </>
      )}
      {post.pergunta && (
        <div className={post.mensagem ? 'mt-3 border-t border-gold/30 pt-3' : undefined}>
          <h3 className="eyebrow">Pergunta da semana</h3>
          <p className="mt-2 whitespace-pre-wrap break-words font-display text-[19px] leading-snug text-ink">{post.pergunta}</p>
        </div>
      )}
    </section>
  )
}
