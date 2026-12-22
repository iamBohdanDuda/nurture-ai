import {
  COMMON_SYMPTOMS,
  DIETARY_PREFERENCES,
  HEALTH_CONDITIONS,
  LABOR_SIGNS_GUIDE,
  PRENATAL_VITAMINS,
  getMultipleWeekNote,
  getWeekInfo,
  hasGdmCondition,
  hasHypertensionCondition,
} from './pregnancy';

describe('pregnancy utilities', () => {
  it('returns clinical week-specific fetal development information', () => {
    expect(getWeekInfo(20)).toEqual({
      week: 20,
      fruitName: 'Banana',
      comparisonName: 'Banana',
      babyLength: '16 cm',
      babyWeight: '300 g',
      lengthBasis: 'crl',
      description: 'Midpoint of a 40-week timeline. Weeks 21+ switch from crown–rump (CRL) to head–heel (CHL) length.',
    });
    expect(getWeekInfo(21).lengthBasis).toBe('chl');
    expect(getWeekInfo(40)).toMatchObject({
      week: 40,
      fruitName: 'Pumpkin',
      comparisonName: 'Pumpkin',
      babyWeight: '3.5 kg',
      lengthBasis: 'chl',
    });
  });

  it('clamps unsupported early and late weeks to calm content', () => {
    expect(getWeekInfo(0)).toMatchObject({ week: 4, comparisonName: 'Poppy seed' });
    expect(getWeekInfo(3)).toEqual(getWeekInfo(4));
    expect(getWeekInfo(40).description).not.toMatch(/welcome, baby/i);
    expect(getWeekInfo(41)).toMatchObject({ week: 41, comparisonName: 'Pumpkin' });
    expect(getWeekInfo(42)).toMatchObject({ week: 42, comparisonName: 'Pumpkin' });
    expect(getWeekInfo(43)).toEqual(getWeekInfo(42));
  });

  it('returns distinct records so changing one result cannot corrupt shared week data', () => {
    const first = getWeekInfo(12);
    const second = getWeekInfo(12);

    expect(first).toEqual(second);
    expect(first).not.toBe(second);
    first.description = 'Changed by a consumer';
    expect(getWeekInfo(12).description).toContain('Early reflex movements');
  });

  it('provides every supported week from 4 through 42 with non-exclamatory copy', () => {
    for (let week = 4; week <= 42; week += 1) {
      const info = getWeekInfo(week);
      expect(info).toEqual({
        week,
        fruitName: expect.any(String),
        comparisonName: expect.any(String),
        babyLength: expect.any(String),
        babyWeight: expect.any(String),
        lengthBasis: week <= 20 ? 'crl' : 'chl',
        description: expect.any(String),
      });
      expect(info.comparisonName.length).toBeGreaterThan(0);
      expect(info.description).not.toContain('!');
    }
  });

  it('returns multiples notes only for twins and triplets', () => {
    expect(getMultipleWeekNote(20, 1)).toBeNull();
    expect(getMultipleWeekNote(36, 2)).toContain('36–37');
    expect(getMultipleWeekNote(32, 3)).toContain('32–34');
  });

  it('detects GDM and hypertension conditions case-insensitively', () => {
    expect(hasGdmCondition(['Gestational diabetes'])).toBe(true);
    expect(hasGdmCondition(['Anemia'])).toBe(false);
    expect(hasHypertensionCondition(['Preeclampsia'])).toBe(true);
    expect(hasHypertensionCondition(['High blood pressure'])).toBe(true);
    expect(hasHypertensionCondition([])).toBe(false);
  });

  it('provides non-empty unique labor signs guidance with an urgent warning item', () => {
    const ids = LABOR_SIGNS_GUIDE.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(LABOR_SIGNS_GUIDE.every((item) => item.title.trim().length > 0 && item.detail.trim().length > 0)).toBe(true);
    expect(LABOR_SIGNS_GUIDE.some((item) => item.urgent)).toBe(true);
  });

  it('keeps choice lists free of duplicate labels and empty values', () => {
    const lists = [COMMON_SYMPTOMS, PRENATAL_VITAMINS, DIETARY_PREFERENCES, HEALTH_CONDITIONS];
    for (const list of lists) {
      expect(new Set(list).size).toBe(list.length);
      expect(list.every((item) => item.trim().length > 0)).toBe(true);
    }
    expect(HEALTH_CONDITIONS).toContain('None of the above');
    expect(PRENATAL_VITAMINS).toContain('Folic Acid');
  });
});
