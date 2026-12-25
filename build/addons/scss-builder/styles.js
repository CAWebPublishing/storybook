import { previewPreStyle } from "../shared/styles.js";
import {
  formStyle,
  fieldStyle,
  inputStyle,
  legendStyle,
  panelsRowStyle,
  sidePaneStyle,
  previewPaneStyle,
  previewTabsStyle,
  previewTabButtonStyle
} from "../shared/styles.js";
const toolbarStyle = {
  display: "flex",
  gap: 8,
  alignItems: "center",
  flexWrap: "wrap",
  gridColumn: "1 / -1"
};
const textareaStyle = {
  ...previewPreStyle,
  width: "100%",
  boxSizing: "border-box",
  fontFamily: "monospace",
  resize: "none"
};
const rowStyle = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  gap: 6
};
const declarationActionsStyle = {
  display: "flex",
  gap: 6,
  alignItems: "center",
  justifyContent: "space-between"
};
export {
  declarationActionsStyle,
  fieldStyle,
  formStyle,
  inputStyle,
  legendStyle,
  panelsRowStyle,
  previewPaneStyle,
  previewTabButtonStyle,
  previewTabsStyle,
  rowStyle,
  sidePaneStyle,
  textareaStyle,
  toolbarStyle
};
