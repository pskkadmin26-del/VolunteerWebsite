// =====================================================================
//  The word for the people who sign up ("volunteer" / "volunteers"),
//  from config.js (PERSON and PEOPLE). Every page uses these, so changing
//  the two lines in config.js changes the word everywhere on the website.
//
//    W.person  'volunteer'     W.Person  'Volunteer'   (start of a sentence)
//    W.people  'volunteers'    W.People  'Volunteers'
// =====================================================================
import { CONFIG } from '../config.js';

const clean = (value, fallback) => {
  const text = String(value ?? '').trim();
  return text || fallback;
};
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

const person = clean(CONFIG.PERSON, 'volunteer');
const people = clean(CONFIG.PEOPLE, `${person}s`);

export const W = Object.freeze({ person, people, Person: capital(person), People: capital(people) });

/** "1 volunteer", "3 volunteers" */
export const countPeople = (n, fmt = String) => `${fmt(n)} ${n === 1 ? W.person : W.people}`;
