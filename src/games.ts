import type { DatabaseSync } from 'node:sqlite'
import { randomInt } from 'node:crypto'
export const modes = ['velha', 'memoria', 'forca', 'naval', '2048', 'digitacao']
export function slide(board: number[], direction: string) {
  const out = Array<number>(16).fill(0)
  for (let i = 0; i < 4; i++) {
    const row = [0, 1, 2, 3].map((j) =>
      ['cima', 'baixo'].includes(direction) ? j * 4 + i : i * 4 + j,
    )
    if (['baixo', 'direita'].includes(direction)) row.reverse()
    const nums = row.map((j) => board[j]).filter(Boolean)
    let cursor = 0
    for (let j = 0; j < nums.length; j++) {
      let v = nums[j]
      if (v === nums[j + 1]) {
        v *= 2
        j++
      }
      out[row[cursor++]] = v
    }
  }
  return out
}
function pick<T>(arr: T[]) {
  return arr[randomInt(arr.length)]
}
function spawn(board: number[]) {
  const free = board.flatMap((v, i) => (v ? [] : [i]))
  if (free.length) board[pick(free)] = randomInt(10) ? 2 : 4
}
function display(a: (number | string)[], width: number) {
  return (
    '\u0060\u0060\u0060\n' +
    a
      .map(
        (v, i) =>
          String(v || '·').padStart(width === 4 ? 5 : 3) +
          ((i + 1) % width ? '' : '\n'),
      )
      .join('') +
    '\u0060\u0060\u0060'
  )
}
const lines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
]
export function turn(
  db: DatabaseSync,
  g: string,
  u: string,
  mode: string,
  input: string,
) {
  const k = 'game-' + u + '-' + mode
  const raw = db.prepare('SELECT v FROM options WHERE g=? AND k=?').get(g, k)
  const fresh = !raw || input === 'reiniciar'
  const words = [
    'cerejeira',
    'sabedoria',
    'montanha',
    'universo',
    'labirinto',
    'tempestade',
    'santuario',
  ]
  const s: {
    board: number[]
    word: string
    used: string
    tries: number
    start: number
  } = fresh
    ? {
        board: Array(16).fill(0),
        word: pick(words),
        used: '',
        tries: 0,
        start: Date.now(),
      }
    : JSON.parse(String(raw.v))
  let msg = '',
    end = false,
    win = false
  const move = fresh ? '' : input.trim().toLowerCase()
  const a = s.board
  const pos = Number(move) - 1
  const valid = Number.isInteger(pos) && pos >= 0
  switch (mode) {
    case 'velha': {
      const won = (v: number) =>
        lines.some((line) => line.every((i) => a[i] === v))
      if (valid && pos < 9 && !a[pos]) {
        a[pos] = 1
        win = won(1)
        const free = a.slice(0, 9).flatMap((v, i) => (v ? [] : [i]))
        if (!win && free.length) a[pick(free)] = 2
        end = win || won(2) || !free.length
      }
      msg =
        'Você joga com X. Escolha uma casa de 1 a 9.' +
        display(
          a
            .slice(0, 9)
            .map((v, i) => (v === 1 ? 'X' : v === 2 ? 'O' : String(i + 1))),
          3,
        )
      break
    }
    case 'forca': {
      if (/^[a-z]$/.test(move) && !s.used.includes(move)) {
        s.used += move
        if (!s.word.includes(move)) s.tries++
      }
      win = [...s.word].every((x) => s.used.includes(x))
      end = win || s.tries >= 6
      msg =
        (end
          ? s.word
          : [...s.word].map((x) => (s.used.includes(x) ? x : '·')).join(' ')) +
        '\nLetras usadas · ' +
        (s.used || 'nenhuma') +
        ' · ' +
        (6 - s.tries) +
        ' erros restantes'
      break
    }
    case 'naval': {
      if (fresh)
        while (a.filter((x) => x === 1).length < 3) a[randomInt(16)] = 1
      if (valid && pos < 16 && a[pos] < 2) {
        a[pos] += 2
        s.tries++
      }
      win = !a.includes(1)
      end = win || s.tries >= 10
      msg =
        'Encontre três navios em 10 tiros. Casas 1–16.' +
        display(
          a.map((x) => (x === 3 ? 'X' : x === 2 ? '~' : end && x ? 'N' : '·')),
          4,
        )
      break
    }
    case 'memoria': {
      if (fresh) {
        const pool = [1, 1, 2, 2, 3, 3, 4, 4]
        s.board = Array.from(
          { length: 8 },
          () => pool.splice(randomInt(pool.length), 1)[0],
        )
      }
      const [x, y] = move.split(/\s+/).map((v) => Number(v) - 1)
      const b = s.board
      if (x !== y && b[x] > 0 && b[y] > 0) {
        s.tries++
        if (b[x] === b[y]) {
          b[x] *= -1
          b[y] *= -1
        }
      }
      win = b.every((v) => v < 0)
      end = win || s.tries >= 10
      msg =
        'Escolha duas casas de 1 a 8, como 2 5. Tentativas ' +
        s.tries +
        '/10' +
        display(
          b.map((v, i) =>
            v < 0 || i === x || i === y
              ? String.fromCharCode(64 + Math.abs(v))
              : '·',
          ),
          4,
        )
      break
    }
    case '2048': {
      if (fresh) {
        spawn(a)
        spawn(a)
      }
      const directions = ['cima', 'baixo', 'esquerda', 'direita']
      if (directions.includes(move)) {
        const next = slide(a, move)
        if (String(next) !== String(a)) {
          spawn(next)
          s.board = next
        }
      }
      win = s.board.includes(2048)
      end =
        win ||
        directions.every((d) => String(slide(s.board, d)) === String(s.board))
      msg = 'Use cima, baixo, esquerda ou direita.' + display(s.board, 4)
      break
    }
    case 'digitacao': {
      if (fresh) s.word += ' ' + pick(words) + ' ' + pick(words)
      end = !!move || Date.now() - s.start > 30000
      win = move === s.word && Date.now() - s.start <= 30000
      msg = 'Digite em até 30 segundos · ' + s.word
      break
    }
    default:
      throw Error('Jogo inválido')
  }
  if (end) db.prepare('DELETE FROM options WHERE g=? AND k=?').run(g, k)
  else
    db.prepare('INSERT OR REPLACE INTO options VALUES(?,?,?)').run(
      g,
      k,
      JSON.stringify(s),
    )
  return {
    win,
    msg:
      msg +
      (end
        ? win
          ? '\nVitória!'
          : '\nFim da partida.'
        : '\nContinue com /partida e informe a jogada.'),
  }
}
