/**
 * adapters.js — адаптери зовнішніх систем (патерн «Адаптер»).
 * У навчальній версії це імітатори (заглушки) сервісів Держгеокадастру (ДЗК),
 * банку та Державного реєстру речових прав (ДРРП). Вони мають той самий
 * інтерфейс, що й реальні клієнти, тому заміна на справжні API (через
 * систему електронної взаємодії «Трембіта») не потребує змін у бізнес-логіці.
 */
'use strict';
const crypto = require('node:crypto');

/** Формат кадастрового номера: КОАТУУ(10):зона(2):квартал(3):ділянка(4). */
const CAD_RE = /^\d{10}:\d{2}:\d{3}:\d{4}$/;

/** Імітація реєстру обтяжень: ділянки під арештом або забороною відчуження. */
const ENCUMBERED = new Map([
  ['4610137500:02:005:0099', 'Арешт за рішенням суду'],
  ['4623686400:07:001:0010', 'Заборона відчуження (іпотека)'],
]);

const DzkAdapter = {
  /**
   * Перевіряє ділянку в Державному земельному кадастрі.
   * @returns {{ok:boolean, error?:string}}
   */
  checkParcel(cadNum) {
    if (!CAD_RE.test(cadNum)) return { ok: false, error: 'Невірний формат кадастрового номера (очікується XXXXXXXXXX:XX:XXX:XXXX)' };
    if (ENCUMBERED.has(cadNum)) return { ok: false, error: `ДЗК: ${ENCUMBERED.get(cadNum)}` };
    return { ok: true };
  },
};

const BankAdapter = {
  /**
   * Проводить платіж. У навчальній версії платіж відхиляється, якщо сума
   * перевищує ліміт або номер картки закінчується на 0000 (тестовий випадок).
   */
  pay(amount, cardLast4 = '1111') {
    if (amount > 50_000_000) return { ok: false, error: 'Банк: перевищено ліміт операції' };
    if (cardLast4 === '0000') return { ok: false, error: 'Банк: недостатньо коштів' };
    return { ok: true, txId: 'TX-' + crypto.randomBytes(5).toString('hex').toUpperCase() };
  },
};

const DrrpAdapter = {
  /** Реєструє право власності та повертає номер витягу з ДРРП. */
  registerOwnership(cadNum, newOwnerPib) {
    const no = String(Date.now()).slice(-9);
    return { ok: true, extractNo: `ДРРП-${no}`, text: `Право власності на ділянку ${cadNum} зареєстровано за: ${newOwnerPib}` };
  },
};

module.exports = { DzkAdapter, BankAdapter, DrrpAdapter, CAD_RE };
