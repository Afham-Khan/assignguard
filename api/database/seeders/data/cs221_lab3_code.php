<?php

/*
 * Demo code for CS-221 "Lab 3: Linked List Implementation", keyed by student number suffix => [file name, code].
 *   002 renames a few identifiers and rewrites the comments of 001 (like fixture code_02),
 *   006 is a byte-for-byte copy of 004 (caught by sha256), the rest are independent.
 */

return [
    '001' => ['linked_list.py', <<<'PY'
        # Lab 3 - singly linked list
        class Node:
            def __init__(self, data):
                self.data = data
                self.next = None


        class LinkedList:
            def __init__(self):
                self.head = None
                self.size = 0

            def insert(self, data, index=None):
                node = Node(data)
                if index is None:
                    index = self.size
                if index == 0:
                    node.next = self.head
                    self.head = node
                else:
                    prev = self.head
                    for _ in range(index - 1):
                        prev = prev.next
                    node.next = prev.next
                    prev.next = node
                self.size += 1

            def delete(self, data):
                prev, cur = None, self.head
                while cur is not None and cur.data != data:
                    prev, cur = cur, cur.next
                if cur is None:
                    return False
                if prev is None:
                    self.head = cur.next
                else:
                    prev.next = cur.next
                self.size -= 1
                return True

            def search(self, data):
                cur, pos = self.head, 0
                while cur is not None:
                    if cur.data == data:
                        return pos
                    cur, pos = cur.next, pos + 1
                return -1

            def reverse(self):
                prev, cur = None, self.head
                while cur is not None:
                    nxt = cur.next
                    cur.next = prev
                    prev, cur = cur, nxt
                self.head = prev


        if __name__ == "__main__":
            lst = LinkedList()
            for value in [5, 10, 15]:
                lst.insert(value)
            lst.insert(1, 0)
            print("search 10 ->", lst.search(10))
            print("delete 15 ->", lst.delete(15))
            lst.reverse()
            print("head after reverse ->", lst.head.data)
        PY],

    '002' => ['linkedlist.py', <<<'PY'
        # Singly linked list for the data structures lab
        class Node:
            def __init__(self, value):
                self.value = value
                self.next = None


        class LinkedList:
            def __init__(self):
                self.head = None
                self.count = 0

            def insert(self, value, index=None):
                node = Node(value)
                if index is None:
                    index = self.count
                if index == 0:
                    node.next = self.head
                    self.head = node
                else:
                    before = self.head
                    for _ in range(index - 1):
                        before = before.next
                    node.next = before.next
                    before.next = node
                self.count += 1

            def delete(self, value):
                before, cur = None, self.head
                while cur is not None and cur.value != value:
                    before, cur = cur, cur.next
                if cur is None:
                    return False
                if before is None:
                    self.head = cur.next
                else:
                    before.next = cur.next
                self.count -= 1
                return True

            def search(self, value):
                cur, pos = self.head, 0
                while cur is not None:
                    if cur.value == value:
                        return pos
                    cur, pos = cur.next, pos + 1
                return -1

            def reverse(self):
                before, cur = None, self.head
                while cur is not None:
                    following = cur.next
                    cur.next = before
                    before, cur = cur, following
                self.head = before


        if __name__ == "__main__":
            items = LinkedList()
            for value in [5, 10, 15]:
                items.insert(value)
            items.insert(1, 0)
            print("found 10 at", items.search(10))
            print("removed 15:", items.delete(15))
            items.reverse()
            print("first after reverse:", items.head.value)
        PY],

    '003' => ['LinkedList.java', <<<'JAVA'
        public class LinkedList<T> {
            private static final class Cell<T> {
                T item;
                Cell<T> link;
                Cell(T item, Cell<T> link) { this.item = item; this.link = link; }
            }

            private Cell<T> first;
            private int length;

            public void addFirst(T item) { first = new Cell<>(item, first); length++; }

            public void addLast(T item) {
                if (first == null) { addFirst(item); return; }
                Cell<T> walker = first;
                while (walker.link != null) walker = walker.link;
                walker.link = new Cell<>(item, null);
                length++;
            }

            public boolean remove(T item) {
                if (first == null) return false;
                if (first.item.equals(item)) { first = first.link; length--; return true; }
                for (Cell<T> c = first; c.link != null; c = c.link) {
                    if (c.link.item.equals(item)) { c.link = c.link.link; length--; return true; }
                }
                return false;
            }

            public int indexOf(T item) {
                int i = 0;
                for (Cell<T> c = first; c != null; c = c.link, i++) if (c.item.equals(item)) return i;
                return -1;
            }

            public void reverse() {
                Cell<T> done = null;
                while (first != null) { Cell<T> rest = first.link; first.link = done; done = first; first = rest; }
                first = done;
            }

            public static void main(String[] args) {
                LinkedList<String> names = new LinkedList<>();
                names.addLast("Ali"); names.addLast("Sara"); names.addFirst("Omar");
                System.out.println(names.indexOf("Sara") + " " + names.remove("Ali") + " " + names.length);
                names.reverse();
                System.out.println(names.first.item);
            }
        }
        JAVA],

    '004' => ['list.cpp', <<<'CPP'
        #include <iostream>
        using namespace std;

        struct Item {
            int key;
            Item* after;
        };

        Item* pushFront(Item* top, int key) {
            return new Item{key, top};
        }

        Item* eraseKey(Item* top, int key, bool& erased) {
            Item** slot = &top;
            while (*slot && (*slot)->key != key) slot = &(*slot)->after;
            erased = *slot != nullptr;
            if (erased) { Item* gone = *slot; *slot = gone->after; delete gone; }
            return top;
        }

        int find(Item* top, int key) {
            for (int i = 0; top; top = top->after, ++i) if (top->key == key) return i;
            return -1;
        }

        Item* flip(Item* top) {
            Item* back = nullptr;
            while (top) { Item* ahead = top->after; top->after = back; back = top; top = ahead; }
            return back;
        }

        int main() {
            Item* top = nullptr;
            for (int k : {30, 20, 10}) top = pushFront(top, k);
            bool erased;
            top = eraseKey(top, 20, erased);
            cout << find(top, 30) << ' ' << erased << '\n';
            top = flip(top);
            cout << top->key << '\n';
            while (top) { Item* next = top->after; delete top; top = next; }
        }
        CPP],

    '005' => ['sll.py', <<<'PY'
        """Linked list with a sentinel so insert and delete never special-case the head."""


        class _Link:
            __slots__ = ("payload", "tail")

            def __init__(self, payload=None, tail=None):
                self.payload, self.tail = payload, tail


        class SentinelList:
            def __init__(self, values=()):
                self._guard = _Link()
                for v in reversed(list(values)):
                    self.push(v)

            def push(self, payload):
                self._guard.tail = _Link(payload, self._guard.tail)

            def remove(self, payload):
                walk = self._guard
                while walk.tail and walk.tail.payload != payload:
                    walk = walk.tail
                if not walk.tail:
                    raise KeyError(payload)
                walk.tail = walk.tail.tail

            def find(self, payload):
                return next((i for i, v in enumerate(self) if v == payload), -1)

            def reversed_in_place(self):
                done, todo = None, self._guard.tail
                while todo:
                    todo.tail, done, todo = done, todo, todo.tail
                self._guard.tail = done
                return self

            def __iter__(self):
                walk = self._guard.tail
                while walk:
                    yield walk.payload
                    walk = walk.tail


        def demo():
            s = SentinelList("abcd")
            s.remove("c")
            assert s.find("d") == 2
            assert list(s.reversed_in_place()) == ["d", "b", "a"]
            print("all checks passed")


        demo()
        PY],

    '007' => ['linked_list.c', <<<'C'
        #include <stdio.h>
        #include <stdlib.h>

        typedef struct entry { double amount; struct entry *nxt; } entry;

        static entry *append(entry *start, double amount) {
            entry *fresh = malloc(sizeof *fresh);
            fresh->amount = amount; fresh->nxt = NULL;
            if (!start) return fresh;
            entry *p = start;
            while (p->nxt) p = p->nxt;
            p->nxt = fresh;
            return start;
        }

        static entry *drop(entry *start, double amount) {
            if (!start) return NULL;
            if (start->amount == amount) { entry *n = start->nxt; free(start); return n; }
            start->nxt = drop(start->nxt, amount);
            return start;
        }

        static int locate(const entry *start, double amount) {
            int at = 0;
            while (start && start->amount != amount) { start = start->nxt; at++; }
            return start ? at : -1;
        }

        static entry *turn_around(entry *start) {
            if (!start || !start->nxt) return start;
            entry *rest = turn_around(start->nxt);
            start->nxt->nxt = start; start->nxt = NULL;
            return rest;
        }

        int main(void) {
            entry *ledger = NULL;
            ledger = append(ledger, 2.5); ledger = append(ledger, 7.0); ledger = append(ledger, 9.75);
            ledger = drop(ledger, 7.0);
            printf("%d\n", locate(ledger, 9.75));
            ledger = turn_around(ledger);
            printf("%.2f\n", ledger->amount);
            return 0;
        }
        C],
];
