import React, { useState } from "react";

export default function CategoryForm({ onSubmit, initialData = {}, onCancel }) {
  const [name, setName] = useState(initialData.name || "");
  const [isActive, setIsActive] = useState(initialData.isActive ?? true);

  function handleSubmit(e) {
    e.preventDefault();
    onSubmit({ name, isActive });
  }

  return (
    <form onSubmit={handleSubmit} className="mb-4 flex items-center flex-wrap gap-2">
      <input
        className="border rounded p-2 mr-2"
        value={name}
        onChange={e => setName(e.target.value)}
        placeholder="Название категории"
        required
      />
      <label className="mr-2">
        <input
          type="checkbox"
          checked={isActive}
          onChange={e => setIsActive(e.target.checked)}
        />{" "}
        Активна
      </label>
      <button type="submit" className="bg-gold text-black px-4 py-2 rounded">
        Сохранить
      </button>
      {onCancel && (
        <button
          type="button"
          className="ml-2 bg-gray-300 text-black px-4 py-2 rounded"
          onClick={onCancel}
        >
          Отмена
        </button>
      )}
    </form>
  );
}