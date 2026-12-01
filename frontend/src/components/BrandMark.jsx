import React from "react";
export function AppMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
      <path className="book-page book-page-left" d="M4.5 8.2c4.1-1.3 8.1-.6 11.5 2v14.4c-3.4-2.6-7.4-3.3-11.5-2V8.2Z" />
      <path className="book-page book-page-right" d="M27.5 8.2c-4.1-1.3-8.1-.6-11.5 2v14.4c3.4-2.6 7.4-3.3 11.5-2V8.2Z" />
      <path className="book-spine" d="M16 10.3v14.4" />
      <path className="book-detail" d="M7.5 12.1c2.5-.4 4.8 0 6.8 1.2M7.5 16c2.5-.4 4.8 0 6.8 1.2m10.2-5.1c-2.5-.4-4.8 0-6.8 1.2m6.8 2.7c-2.5-.4-4.8 0-6.8 1.2" />
      <path className="book-bookmark" d="M21.2 5.2h4.2v6.2l-2.1-1.5-2.1 1.5V5.2Z" />
    </svg>
  );
}
