import { describe, expect, it } from 'vitest'
import { cleanImage, IMAGE_TEXT, shownSize } from './images'

const ok = { id: 'abcdefgh-1', w: 800, h: 600, data: '/9j/4AAQSkZJRg==' }

describe('聊天图片', () => {
  it('只收 JPEG，多出来的字段不留', () => {
    expect(cleanImage({ ...ok, extra: 1 })).toEqual(ok)
    // PNG、带 data: 前缀的、夹着别的字符的都不收
    for (const data of ['iVBORw0KGgo=', `data:image/jpeg;base64,${ok.data}`, '/9j/<script>', '', 5]) expect(cleanImage({ ...ok, data })).toBeNull()
  })
  it('编号、尺寸不对，太大的不收', () => {
    for (const bad of [{ id: 'a' }, { id: '../../etc/passwd' }, { w: 0 }, { h: 99999 }, { w: '800' }, { data: `/9j/${'A'.repeat(IMAGE_TEXT)}` }]) expect(cleanImage({ ...ok, ...bad })).toBeNull()
    expect(cleanImage(null)).toBeNull()
    expect(cleanImage('x')).toBeNull()
  })
  it('显示大小：按比例缩，不放大；太扁太长的留一个看得清的宽高', () => {
    expect(shownSize(1440, 720)).toEqual({ width: 220, height: 110 })
    expect(shownSize(100, 90)).toEqual({ width: 100, height: 90 })
    expect(shownSize(1440, 60)).toEqual({ width: 220, height: 56 })
    expect(shownSize(60, 1440)).toEqual({ width: 72, height: 220 })
  })
})
