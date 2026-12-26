import { test } from 'vitest';
import { checkRank } from './rankCheck';

test('the self check finishes every job of the engineer', () => { checkRank('engineer'); }, 60000);
test('the self check finishes every ticket of the lead engineer', () => { checkRank('lead'); }, 60000);
