import { toCsv } from './csv.js';

describe('toCsv', () => {
  const line = (value: string | number | null) =>
    toCsv(['a'], [[value]]).split('\r\n')[1];

  it('quotes only what needs it', () => {
    expect(line('plain')).toBe('plain');
    expect(line('a,b')).toBe('"a,b"');
    expect(line('say "hi"')).toBe('"say ""hi"""');
    expect(line('two\nlines')).toBe('"two\nlines"');
    expect(line(null)).toBe('');
  });

  it('stops a spreadsheet running a cell as a formula', () => {
    expect(line('=1+1')).toBe("'=1+1");
    expect(line('+cmd')).toBe("'+cmd");
    expect(line('-2+3')).toBe("'-2+3");
    expect(line('@sum')).toBe("'@sum");
    expect(line('=HYPERLINK("x","y")')).toBe('"\'=HYPERLINK(""x"",""y"")"');
  });

  it('leaves numbers as numbers', () => {
    expect(line(-5)).toBe('-5');
    expect(line('0.00150000')).toBe('0.00150000');
  });
});
