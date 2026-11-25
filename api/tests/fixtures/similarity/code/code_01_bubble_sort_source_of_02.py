# Lab 3 - sorting student marks with bubble sort
# Author: student one


def bubble_sort(marks):
    """Sort a list of marks in ascending order using bubble sort."""
    items = list(marks)
    size = len(items)
    for i in range(size - 1):
        swapped = False
        for j in range(size - 1 - i):
            if items[j] > items[j + 1]:
                items[j], items[j + 1] = items[j + 1], items[j]
                swapped = True
        if not swapped:
            break  # already sorted, stop early
    return items


def average(marks):
    if len(marks) == 0:
        return 0
    return sum(marks) / len(marks)


def grade_report(marks):
    ordered = bubble_sort(marks)
    print("Sorted marks:", ordered)
    print("Highest mark:", ordered[-1])
    print("Lowest mark:", ordered[0])
    print("Average mark: %.2f" % average(ordered))
    return ordered


if __name__ == "__main__":
    grade_report([67, 45, 89, 72, 50, 91, 38, 77])
