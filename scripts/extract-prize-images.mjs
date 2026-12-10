import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { inflateRawSync } from 'node:zlib'
import { resolve } from 'node:path'

const xlsxPath = resolve(process.cwd(), '.cd', 'Quà tặng Tất niên 1.xlsx')
const outDir = resolve(process.cwd(), 'public', 'images', 'prizes')
mkdirSync(outDir, { recursive: true })

const buf = readFileSync(xlsxPath)

// Locate End of Central Directory (EOCD) signature 0x06054b50
let eocdOffset = -1
for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
  if (buf.readUInt32LE(i) === 0x06054b50) {
    eocdOffset = i
    break
  }
}
if (eocdOffset === -1) {
  throw new Error('Invalid ZIP/XLSX archive: EOCD not found')
}

const totalEntries = buf.readUInt16LE(eocdOffset + 10)
const cdOffset = buf.readUInt32LE(eocdOffset + 16)

let ptr = cdOffset
let extracted = 0

for (let i = 0; i < totalEntries; i++) {
  if (buf.readUInt32LE(ptr) !== 0x02014b50) break
  const compressionMethod = buf.readUInt16LE(ptr + 10)
  const compressedSize = buf.readUInt32LE(ptr + 20)
  const fileNameLen = buf.readUInt16LE(ptr + 28)
  const extraLen = buf.readUInt16LE(ptr + 30)
  const commentLen = buf.readUInt16LE(ptr + 32)
  const localHeaderOffset = buf.readUInt32LE(ptr + 42)
  const entryName = buf.subarray(ptr + 46, ptr + 46 + fileNameLen).toString('utf8')

  const match = /^xl\/media\/image([1-9])\.png$/.exec(entryName)
  if (match) {
    const idx = match[1]
    const localNameLen = buf.readUInt16LE(localHeaderOffset + 26)
    const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28)
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen
    const rawSlice = buf.subarray(dataStart, dataStart + compressedSize)
    const fileData = compressionMethod === 0 ? rawSlice : inflateRawSync(rawSlice)
    const targetPath = resolve(outDir, `prize-${idx}.png`)
    writeFileSync(targetPath, fileData)
    console.log(`Extracted ${entryName} -> public/images/prizes/prize-${idx}.png (${fileData.length} bytes)`)
    extracted++
  }

  ptr += 46 + fileNameLen + extraLen + commentLen
}

if (extracted !== 9) {
  throw new Error(`Expected 9 prize images, extracted ${extracted}`)
}
console.log('Successfully extracted all 9 prize images.')
