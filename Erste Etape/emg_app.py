"""
EMG Muskel-Tracker - Live-Anzeige, Wiederholungszaehlung & CSV-Logging
"""

import argparse
import csv
import time
import random
from collections import deque
from datetime import datetime

import matplotlib
matplotlib.use("TkAgg")  # falls das Fehler gibt: z.B. auf "Qt5Agg" umstellen
import matplotlib.pyplot as plt
import matplotlib.animation as animation

# ---------- Einstellungen (kannst du frei anpassen) ----------
BUFFER_SIZE = 300           # wie viele Punkte im Live-Plot sichtbar sind
SMOOTHING_WINDOW = 10       # Fenstergroesse fuer den gleitenden Mittelwert
THRESHOLD_HIGH_DEFAULT = 550   # ab diesem gleitenden Mittelwert gilt es als "Flex"
THRESHOLD_LOW_FACTOR = 0.8     # Signal muss unter threshold * 0.8 fallen,
                                # damit der naechste Flex wieder gezaehlt wird
CSV_FILENAME = f"emg_log_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"


# ---------- Datenquellen ----------
def read_simulated():
    """
    Erzeugt ein EMG-aehnliches Signal: Grundrauschen + gelegentliche 'Flexe'.
    Ersetzt fuer's Entwickeln den echten Sensor.
    """
    flexing = False
    flex_timer = 0
    while True:
        baseline = 200 + random.gauss(0, 15)  # leichtes Rauschen um eine Baseline

        # Ab und zu zufaellig einen "Flex" (Muskelkontraktion) simulieren
        if not flexing and random.random() < 0.01:
            flexing = True
            flex_timer = random.randint(15, 40)

        if flexing:
            value = baseline + 500 + random.gauss(0, 60)
            flex_timer -= 1
            if flex_timer <= 0:
                flexing = False
        else:
            value = baseline

        yield max(0, value)
        time.sleep(0.02)  # ~50 Werte/Sekunde, aehnlich einem echten Sensor


def read_serial(port, baudrate=115200):
    """
    Liest echte Werte vom Arduino/ESP32 ueber die serielle Schnittstelle.
    """
    import serial  # nur importiert, wenn dieser Modus tatsaechlich genutzt wird
    with serial.Serial(port, baudrate, timeout=1) as ser:
        while True:
            line = ser.readline().decode("utf-8", errors="ignore").strip()
            if line:
                try:
                    yield float(line)
                except ValueError:
                    continue  # keine gueltige Zahl in der Zeile, ignorieren


# ---------- Hauptprogramm ----------
def main():
    parser = argparse.ArgumentParser(description="EMG Muskel-Tracker")
    parser.add_argument("--mode", choices=["simulate", "serial"], default="simulate",
                         help="Datenquelle: 'simulate' zum Testen ohne Hardware, "
                              "'serial' fuer den echten Sensor")
    parser.add_argument("--port", default="COM3",
                         help="Serieller Port, z.B. COM3 (Windows) oder /dev/ttyUSB0 (Linux/Mac)")
    parser.add_argument("--threshold", type=float, default=THRESHOLD_HIGH_DEFAULT,
                         help="Schwellenwert fuer die Wiederholungs-Erkennung")
    args = parser.parse_args()

    data_source = read_simulated() if args.mode == "simulate" else read_serial(args.port)

    values = deque([0] * BUFFER_SIZE, maxlen=BUFFER_SIZE)
    smoothing_buffer = deque(maxlen=SMOOTHING_WINDOW)
    rep_count = 0
    is_flexing = False  # Hysterese-Zustand, verhindert Doppel-Zaehlung

    csv_file = open(CSV_FILENAME, "w", newline="")
    csv_writer = csv.writer(csv_file)
    csv_writer.writerow(["timestamp", "rohwert", "gleitender_mittelwert", "wiederholungen"])

    fig, (ax_raw, ax_count) = plt.subplots(2, 1, figsize=(9, 6))
    line_raw, = ax_raw.plot(range(BUFFER_SIZE), list(values))
    ax_raw.axhline(args.threshold, color="red", linestyle="--", label="Schwellenwert")
    ax_raw.set_ylim(0, 1000)
    ax_raw.set_title(f"EMG-Signal (live) - Modus: {args.mode}")
    ax_raw.legend(loc="upper right")

    count_text = ax_count.text(0.5, 0.5, "0", fontsize=60, ha="center", va="center")
    ax_count.axis("off")
    ax_count.set_title("Wiederholungen")

    def update(frame):
        nonlocal rep_count, is_flexing
        raw = next(data_source)

        smoothing_buffer.append(raw)
        avg = sum(smoothing_buffer) / len(smoothing_buffer)
        values.append(avg)

        # Schwellenwert-Erkennung mit Hysterese
        if not is_flexing and avg > args.threshold:
            is_flexing = True
            rep_count += 1
        elif is_flexing and avg < args.threshold * THRESHOLD_LOW_FACTOR:
            is_flexing = False

        csv_writer.writerow([datetime.now().isoformat(), raw, avg, rep_count])
        csv_file.flush()

        line_raw.set_ydata(list(values))
        count_text.set_text(str(rep_count))
        return line_raw, count_text

    ani = animation.FuncAnimation(fig, update, interval=20, blit=False, cache_frame_data=False)
    try:
        plt.tight_layout()
        plt.show()
    finally:
        csv_file.close()
        print(f"Daten gespeichert in: {CSV_FILENAME}")


if __name__ == "__main__":
    main()
