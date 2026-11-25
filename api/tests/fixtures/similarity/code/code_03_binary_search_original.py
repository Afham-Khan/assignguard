# Lab 3 - find a student by roll number using binary search


def binary_search(roll_numbers, target):
    low, high = 0, len(roll_numbers) - 1
    while low <= high:
        mid = (low + high) // 2
        if roll_numbers[mid] == target:
            return mid
        if roll_numbers[mid] < target:
            low = mid + 1
        else:
            high = mid - 1
    return -1


def find_student(students, roll):
    rolls = sorted(students.keys())
    index = binary_search(rolls, roll)
    if index == -1:
        return None
    return students[rolls[index]]


if __name__ == "__main__":
    register = {1042: "Sara", 1007: "Bilal", 1088: "Hina", 1015: "Omar"}
    found = find_student(register, 1088)
    print(found if found else "Not found")
