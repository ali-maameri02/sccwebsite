const maxInputBytes = 50 * 1024 * 1024
const maxUploadBytes = 4 * 1024 * 1024

export const coverFormats = 'image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp,.bmp'

export async function prepareDepartmentCover(file: File): Promise<Blob> {
  if (file.size > maxInputBytes) throw new Error('Choose an image no larger than 50 MiB.')
  let image: ImageBitmap
  try {
    image = await createImageBitmap(file)
  } catch {
    throw new Error('Could not open this image. Choose a JPG, PNG, WebP, GIF, AVIF, or BMP.')
  }
  try {
    if (file.size <= maxUploadBytes && image.width * image.height <= 24_000_000) return file
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 2560 / Math.max(image.width, image.height))
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Could not prepare this image for upload.')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)

    for (const quality of [0.9, 0.75, 0.6]) {
      const result = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', quality))
      if (result && result.size <= maxUploadBytes) return result
    }
    throw new Error('Could not compress this image to 4 MiB. Choose a smaller image.')
  } finally {
    image.close()
  }
}
