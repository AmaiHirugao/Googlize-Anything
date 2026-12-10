export function SearchBar({ onSubmit }) {
  return (
    <form className="prompt-bar" onSubmit={onSubmit}>
      <input type="text" name="prompt" placeholder="Ask Workspace AI..." />
      <button type="submit">Send</button>
    </form>
  );
}
