"""Genera las tablas de anchos de js/lib/pdf/font-metrics.js.

Las fuentes estándar del PDF (Helvetica y Helvetica-Bold) no se incrustan: el
lector de PDF ya las tiene. Para alinear y partir texto hay que conocer el ancho
de cada carácter; reportlab trae las métricas oficiales de Adobe (AFM).

Uso: python3 tools/generar-metricas-pdf.py   (imprime las dos tablas)
"""

from reportlab.pdfbase import pdfmetrics


def widths(font: str) -> list[int]:
    """Ancho (milésimas del tamaño) de los códigos WinAnsi 32 a 255."""
    result = []
    for code in range(32, 256):
        try:
            char = bytes([code]).decode("cp1252")
        except UnicodeDecodeError:
            result.append(0)
            continue
        result.append(int(round(pdfmetrics.stringWidth(char, font, 1000))))
    return result


if __name__ == "__main__":
    for font in ("Helvetica", "Helvetica-Bold"):
        print(font, widths(font))
