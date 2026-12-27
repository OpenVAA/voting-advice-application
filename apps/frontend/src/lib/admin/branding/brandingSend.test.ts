import { describe, expect, it } from 'vitest';
import { altOf, filesOf, textFieldsOf } from './brandingSend';

const LIGHT = new File(['x'], 'light.png');

function form(): FormData {
  const formData = new FormData();
  formData.set('light', LIGHT);
  formData.set('dark', new File([], ''));
  formData.set('alt.en', 'Our team');
  formData.set('alt.fi', '');
  formData.set('href', 'https://partner.example/');
  return formData;
}

describe('the fields of a branding form', () => {
  it('give the chosen files by the names of their inputs, without the empty ones', () => {
    const files = filesOf(form());
    expect(Object.keys(files)).toEqual(['light']);
    expect(files.light.name).toBe('light.png');
  });

  it('give the alt texts by locale, an emptied one included', () => {
    expect(altOf(form())).toEqual({ en: 'Our team', fi: '' });
  });

  it('give the text fields without the files', () => {
    expect(textFieldsOf(form())).toEqual({ 'alt.en': 'Our team', 'alt.fi': '', href: 'https://partner.example/' });
  });
});
