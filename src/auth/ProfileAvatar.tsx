import { useEffect, useState } from 'react'
import { getSupabase } from '../lib/supabase'
import { NavProfile } from '../ui/icons'
import { useAuth } from './AuthContext'

const bucket = 'profile-avatars'
const avatarPath = (userId: string) => `${userId}/avatar.jpg`
const avatarChanged = 'pao:avatar-changed'

export async function saveProfileAvatar(userId: string, file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
    throw new Error('Escolha uma imagem JPG, PNG ou WebP de até 10 MB.')
  }
  const client = getSupabase()
  if (!client) throw new Error('O serviço de fotos está indisponível.')
  let image: ImageBitmap
  try {
    image = await createImageBitmap(file)
  } catch {
    throw new Error('Esta imagem não pôde ser aberta. Tente outro arquivo JPG, PNG ou WebP.')
  }
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')
  const size = Math.min(image.width, image.height)
  ctx?.drawImage(image, (image.width - size) / 2, (image.height - size) / 2, size, size, 0, 0, 256, 256)
  image.close()
  const blob = ctx && await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86))
  if (!blob) throw new Error('Não foi possível preparar a imagem.')
  const { error } = await (await client).storage.from(bucket).upload(avatarPath(userId), blob, {
    upsert: true, contentType: 'image/jpeg', cacheControl: '0',
  })
  if (error) {
    if (/bucket not found|nosuchbucket/i.test(error.message)) {
      throw new Error('O armazenamento de fotos ainda não está disponível neste ambiente.')
    }
    if (/row.level security|unauthorized|forbidden/i.test(error.message)) {
      throw new Error('O servidor recusou o envio da foto. Confira o acesso da sua conta e a configuração do armazenamento.')
    }
    throw new Error('Não foi possível salvar a foto. Confira sua conexão e tente novamente.')
  }
  window.dispatchEvent(new Event(avatarChanged))
}

export function ProfileAvatar({ iconFallback = false }: { iconFallback?: boolean }) {
  const { name, session } = useAuth()
  const userId = session?.user.id
  const [photo, setPhoto] = useState<{ userId: string; url: string } | null>(null)

  useEffect(() => {
    if (!userId) return
    const client = getSupabase()
    if (!client) return
    let disposed = false
    let request = 0
    let objectUrl: string | undefined
    async function load() {
      const sequence = ++request
      try {
        const { data } = await (await client!).storage.from(bucket).download(avatarPath(userId!))
        if (disposed || sequence !== request || !data) return
        if (objectUrl) URL.revokeObjectURL(objectUrl)
        objectUrl = URL.createObjectURL(data)
        setPhoto({ userId: userId!, url: objectUrl })
      } catch {
        // Keep the fallback if Storage is unavailable.
      }
    }
    void load()
    window.addEventListener(avatarChanged, load)
    return () => {
      disposed = true
      window.removeEventListener(avatarChanged, load)
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [userId])

  if (photo && photo.userId === userId) return <img alt="" src={photo.url} className="h-full w-full rounded-full object-cover" />
  if (!name || iconFallback) return <NavProfile />
  return <span aria-hidden="true">{name.charAt(0).toLocaleUpperCase('pt-BR')}</span>
}
