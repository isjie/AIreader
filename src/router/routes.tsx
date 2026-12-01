import BookList from "../containers/lists/bookList";
import LibraryHome from "../containers/lists/libraryHome";
import NoteList from "../containers/lists/noteList";
import EmptyPage from "../containers/emptyPage";

export const routes = [
  { path: "empty", component: EmptyPage },
  { path: "note", component: NoteList },
  { path: "highlight", component: NoteList },
  { path: "home", component: LibraryHome },
  { path: "favorite", component: BookList },
  { path: "recent", component: BookList },
];

