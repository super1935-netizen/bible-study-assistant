import { useState } from "react";
import type { Book } from "../types";

interface Props {
  books: Book[];
  current: number;
  onPick: (b: number, c: number) => void;
  onClose: () => void;
}

export default function Picker({ books, current, onPick, onClose }: Props) {
  const [book, setBook] = useState<Book | null>(null);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal picker" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="성경 선택">
        <header className="modal-head">
          {book ? (
            <button className="link" onClick={() => setBook(null)}>‹ 책 목록</button>
          ) : (
            <strong>책 선택</strong>
          )}
          {book && <strong>{book.ko}</strong>}
          <button className="icon" onClick={onClose} aria-label="닫기">✕</button>
        </header>
        {!book ? (
          ["구약", "신약"].map((label, i) => (
            <section key={label}>
              <h3>{label}</h3>
              <div className="grid books">
                {books.filter((b) => b.ot === (i === 0)).map((b) => (
                  <button key={b.i} className={b.i === current ? "on" : ""} onClick={() => setBook(b)}>
                    {b.ko}
                  </button>
                ))}
              </div>
            </section>
          ))
        ) : (
          <div className="grid chapters">
            {book.verses.map((_, i) => (
              <button key={i} onClick={() => onPick(book.i, i + 1)}>{i + 1}</button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
