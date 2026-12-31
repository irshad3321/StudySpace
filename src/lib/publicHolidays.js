const nationalHolidays = {
  '01-26': 'Republic Day',
  '08-15': 'Independence Day',
  '10-02': 'Gandhi Jayanti'
};

// DoPT Annexure I covers central government offices in Delhi/New Delhi.
const gazettedHolidays = {
  2026: {
    source: 'https://d1jmc0u14z2tmp.cloudfront.net/uploads/media/List-of-Holiday-2026-DoPT-0693911b85f7cc3-00668785.pdf',
    dates: {
      '03-04': 'Holi',
      '03-21': 'Eid al-Fitr',
      '03-26': 'Ram Navami',
      '03-31': 'Mahavir Jayanti',
      '04-03': 'Good Friday',
      '05-01': 'Buddha Purnima',
      '05-27': 'Eid al-Adha (Bakrid)',
      '06-26': 'Muharram',
      '08-26': 'Eid-e-Milad',
      '09-04': 'Janmashtami',
      '10-20': 'Dussehra',
      '11-08': 'Diwali',
      '11-24': 'Guru Nanak Jayanti',
      '12-25': 'Christmas Day'
    }
  },
  2027: {
    source: 'https://nhai.gov.in/assets/pdf/DOPT_List_of_Holidays_2027.pdf',
    dates: {
      '03-10': 'Eid al-Fitr',
      '03-23': 'Holi',
      '03-26': 'Good Friday',
      '04-15': 'Ram Navami',
      '04-19': 'Mahavir Jayanti',
      '05-17': 'Eid al-Adha (Bakrid)',
      '05-20': 'Buddha Purnima',
      '06-16': 'Muharram',
      '08-15': 'Eid-e-Milad',
      '08-25': 'Janmashtami',
      '10-09': 'Dussehra',
      '10-29': 'Diwali',
      '11-14': 'Guru Nanak Jayanti',
      '12-25': 'Christmas Day'
    }
  }
};

export function publicHolidaysOn(date) {
  const year = date.slice(0, 4);
  const day = date.slice(5);
  return [nationalHolidays[day], gazettedHolidays[year]?.dates[day]].filter(Boolean);
}

export function publicHolidaySource(date) {
  return gazettedHolidays[date.slice(0, 4)]?.source;
}
