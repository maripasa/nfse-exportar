#!/usr/bin/env python3
"""Gera os ícones "N" da extensão (verde = ativo, cinza = inativo) sem dependências.

Uso: python3 tools/gerar-icones.py   (a partir da raiz do projeto)
"""
import struct
import zlib
from pathlib import Path

CORES = {"ativo": (0x2E, 0x7D, 0x32), "inativo": (0x9E, 0x9E, 0x9E)}
TAMANHOS = (16, 32, 48, 128)
AMOSTRAS = 4  # supersampling por eixo (anti-aliasing)

# Geometria em coordenadas 0..1.
RAIO = 0.22
X0, X1, Y0, Y1 = 0.24, 0.76, 0.20, 0.80  # caixa do N
HASTE = 0.15  # largura de cada haste e da diagonal


def dentro_do_fundo(x, y):
    cx = min(max(x, RAIO), 1 - RAIO)
    cy = min(max(y, RAIO), 1 - RAIO)
    return (x - cx) ** 2 + (y - cy) ** 2 <= RAIO ** 2


def dentro_do_n(x, y):
    if not (Y0 <= y <= Y1):
        return False
    if X0 <= x <= X0 + HASTE or X1 - HASTE <= x <= X1:
        return True
    t = (y - Y0) / (Y1 - Y0)  # diagonal do topo-esquerdo até a base-direita
    esquerda = X0 + t * (X1 - HASTE - X0)
    return esquerda <= x <= esquerda + HASTE


def pixel(px, py, n, cor):
    fundo = letra = 0
    for sy in range(AMOSTRAS):
        for sx in range(AMOSTRAS):
            x = (px + (sx + 0.5) / AMOSTRAS) / n
            y = (py + (sy + 0.5) / AMOSTRAS) / n
            if dentro_do_fundo(x, y):
                fundo += 1
                if dentro_do_n(x, y):
                    letra += 1
    total = AMOSTRAS * AMOSTRAS
    if not fundo:
        return (0, 0, 0, 0)
    w = letra / fundo  # fração branca dentro do fundo
    r, g, b = (round(c * (1 - w) + 255 * w) for c in cor)
    return (r, g, b, round(255 * fundo / total))


def png(n, cor):
    linhas = b"".join(
        b"\x00" + bytes(c for px in range(n) for c in pixel(px, py, n, cor)) for py in range(n)
    )

    def bloco(tipo, dados):
        return struct.pack(">I", len(dados)) + tipo + dados + struct.pack(">I", zlib.crc32(tipo + dados))

    return (
        b"\x89PNG\r\n\x1a\n"
        + bloco(b"IHDR", struct.pack(">IIBBBBB", n, n, 8, 6, 0, 0, 0))
        + bloco(b"IDAT", zlib.compress(linhas, 9))
        + bloco(b"IEND", b"")
    )


def main():
    pasta = Path(__file__).resolve().parent.parent / "icons"
    pasta.mkdir(exist_ok=True)
    for estado, cor in CORES.items():
        for n in TAMANHOS:
            (pasta / f"n-{estado}-{n}.png").write_bytes(png(n, cor))
    print(f"Ícones gerados em {pasta}")


if __name__ == "__main__":
    main()
