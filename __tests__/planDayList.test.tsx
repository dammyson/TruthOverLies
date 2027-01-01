import React from 'react';
import {Text} from 'react-native';
import renderer, {act, ReactTestRenderer} from 'react-test-renderer';

import {ProgressDay} from '../src/api/devotionalPlans';
import {dayWindow} from '../src/screens/plans/dayWindow';
import {PlanDayList} from '../src/screens/plans/PlanDayList';

jest.mock('../src/context/ThemeContext', () => ({
  useTheme: () => ({colors: {}, isDark: false}),
}));

const days = (total: number, today: number): ProgressDay[] =>
  Array.from({length: total}, (_, i) => {
    const n = i + 1;
    const state = n === 2 ? 'missed' : n < today ? 'completed' : n === today ? 'today' : 'upcoming';
    return {
      dayNumber: n,
      title: `Title ${n}`,
      scriptureReferences: ['John 14:27'],
      date: '2027-01-01',
      state,
      locked: state === 'upcoming',
      completedAt: null,
    };
  });

const texts = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map(t => [t.props.children].flat().join(''));
const titles = (tree: ReactTestRenderer) => texts(tree).filter(t => t.startsWith('Title '));
const press = (tree: ReactTestRenderer, label: string) =>
  act(() => {
    let node = tree.root.findAllByType(Text).find(t => t.props.children === label)!.parent!;
    while (!node.props.onPress) node = node.parent!;
    node.props.onPress();
  });
const render = (element: React.ReactElement) => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = renderer.create(element);
  });
  return tree;
};

describe('dayWindow', () => {
  it.each([
    [30, 12, 10, 17],
    [30, 0, 0, 7],
    [30, 29, 23, 30],
    [7, 3, 0, 7],
    [9, 0, 0, 9],
    [30, -1, 0, 7],
    [0, -1, 0, 0],
  ])('of %i days around index %i is %i to %i', (total, focus, start, end) => {
    expect(dayWindow(total, focus)).toEqual({start, end});
  });
});

describe('PlanDayList', () => {
  it('starts around the focused day and opens the rest on request', () => {
    const tree = render(<PlanDayList days={days(30, 13)} focusDay={13} onOpen={jest.fn()} />);
    expect(titles(tree)).toEqual([11, 12, 13, 14, 15, 16, 17].map(n => `Title ${n}`));
    press(tree, 'Show 10 earlier days · 1 to catch up');
    expect(titles(tree)[0]).toBe('Title 1');
    press(tree, 'Show 13 more days');
    expect(titles(tree)).toHaveLength(30);
    press(tree, 'Hide earlier days');
    press(tree, 'Show fewer days');
    expect(titles(tree)).toHaveLength(7);
  });

  it('opens a year-long plan in steps', () => {
    const tree = render(<PlanDayList days={days(365, 1)} focusDay={1} onOpen={jest.fn()} />);
    press(tree, 'Show 30 of 358 more days');
    expect(titles(tree)).toHaveLength(37);
    press(tree, 'Show 30 of 328 more days');
    expect(titles(tree)).toHaveLength(67);
  });

  it('opens a day, but not a locked one', () => {
    const onOpen = jest.fn();
    const tree = render(<PlanDayList days={days(30, 13)} focusDay={13} onOpen={onOpen} />);
    press(tree, 'Title 13');
    expect(onOpen).toHaveBeenCalledWith(13);
    const locked = tree.root.findAll(n => n.props.accessibilityLabel?.startsWith('Day 14,') && 'disabled' in n.props);
    expect(locked[0].props.disabled).toBe(true);
  });
});
