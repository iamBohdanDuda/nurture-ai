import {
  COMMON_SYMPTOMS,
  DIETARY_PREFERENCES,
  HEALTH_CONDITIONS,
  PRENATAL_VITAMINS,
  getWeekInfo,
} from './pregnancy';

describe('pregnancy utilities', () => {
  it('returns complete week-specific fetal development information', () => {
    expect(getWeekInfo(20)).toEqual({
      week: 20,
      fruitName: 'Banana',
      babyLength: '16 cm',
      babyWeight: '300 g',
      description: 'Halfway there! Swallowing more.',
    });
    expect(getWeekInfo(40)).toMatchObject({
      week: 40,
      fruitName: 'Pumpkin',
      babyWeight: '3.5 kg',
    });
  });

  it('clamps unsupported early and late weeks to useful content', () => {
    expect(getWeekInfo(0)).toMatchObject({ week: 4, fruitName: 'Poppy Seed' });
    expect(getWeekInfo(3)).toEqual(getWeekInfo(4));
    expect(getWeekInfo(41)).toEqual(getWeekInfo(40));
  });

  it('returns distinct records so changing one result cannot corrupt shared week data', () => {
    const first = getWeekInfo(12);
    const second = getWeekInfo(12);

    expect(first).toEqual(second);
    expect(first).not.toBe(second);
    first.description = 'Changed by a consumer';
    expect(getWeekInfo(12).description).toBe('Reflexes starting!');
  });

  it('provides every supported week from 4 through 40', () => {
    for (let week = 4; week <= 40; week += 1) {
      const info = getWeekInfo(week);
      expect(info).toEqual({
        week,
        fruitName: expect.any(String),
        babyLength: expect.any(String),
        babyWeight: expect.any(String),
        description: expect.any(String),
      });
      expect(info.fruitName.length).toBeGreaterThan(0);
      expect(info.description.length).toBeGreaterThan(0);
    }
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
