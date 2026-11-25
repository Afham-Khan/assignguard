"""
Lab 3 submission
Bubble sort implementation written by student two.
"""


def bubble_sort(scores):
    # make a copy so the original list is not changed
    items = list(scores)
    size = len(items)
    for i in range(size - 1):
        swapped = False
        for j in range(size - 1 - i):
            if items[j] > items[j + 1]:
                # swap neighbours
                items[j], items[j + 1] = items[j + 1], items[j]
                swapped = True
        if not swapped:
            break
    return items


def average(scores):
    if len(scores) == 0:
        return 0
    return sum(scores) / len(scores)


def grade_report(scores):
    ordered = bubble_sort(scores)
    print('Marks after sorting ->', ordered)
    print('Top score ->', ordered[-1])
    print('Bottom score ->', ordered[0])
    print('Mean -> %.1f' % average(ordered))
    return ordered


if __name__ == '__main__':
    grade_report([55, 81, 63, 94, 40, 70])
