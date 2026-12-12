import type { Context } from "@buzz/author";
import type { ColorMode } from "./color";
import type { ResolvedModePreview } from "./state";

type BuzzReact = Context["react"];

export interface PreviewProps {
  mode: ColorMode;
  resolved: ResolvedModePreview;
  showNumbers: boolean;
}

export function createPreview(React: BuzzReact) {
  return function Preview({ mode, resolved, showNumbers }: PreviewProps) {
    const modeLabel = mode === "dark" ? "Dark" : "Light";

    return (
      <div className="bcc-preview-col" aria-label={`Live ${modeLabel} preview`}>
        <div className="bcc-preview-head">
          <span>Preview</span>
          <span>{modeLabel}</span>
        </div>

        <div
          className="bcc-preview-window"
          style={{
            backgroundColor: resolved.bgApp,
            color: resolved.textStandard,
            borderColor: resolved.borderStandard,
          }}
        >
          {/* Sidebar preview */}
          <div className="bcc-preview-sidebar" aria-hidden="true">
            <div
              className="bcc-preview-channel-hdr"
              style={{ color: resolved.textSubtle }}
            >
              Channels
            </div>
            <div className="bcc-preview-row" style={{ color: resolved.textStandard }}>
              <span>general</span>
            </div>
            <div
              className="bcc-preview-row"
              style={{
                backgroundColor: resolved.selectedRowFill,
                color: resolved.selectedRowText,
                fontWeight: 600,
              }}
            >
              <span>design</span>
              {showNumbers && (
                <span
                  className="bcc-preview-callout"
                  style={{ top: "-0.45rem", right: "-0.45rem" }}
                >
                  1
                </span>
              )}
            </div>
            <div className="bcc-preview-row" style={{ color: resolved.textStandard }}>
              <span>random</span>
              <span
                className="bcc-preview-unread-pill"
                style={{
                  backgroundColor: resolved.unreadBadgeFill,
                  color: resolved.unreadBadgeText,
                }}
              >
                3
              </span>
              {showNumbers && (
                <span
                  className="bcc-preview-callout"
                  style={{ top: "50%", right: "-0.65rem", transform: "translateY(-50%)" }}
                >
                  5
                </span>
              )}
            </div>
            <div className="bcc-preview-row" style={{ color: resolved.textStandard }}>
              <span>help</span>
            </div>
          </div>

          {/* Chat panel preview */}
          <div
            className="bcc-preview-chat"
            style={{
              backgroundColor: resolved.conversationSurface,
              border: `1px solid ${resolved.conversationBorder}`,
            }}
            aria-hidden="true"
          >
            <div className="bcc-preview-messages">
              <div
                className="bcc-preview-bubble bcc-preview-bubble-received"
                style={{
                  backgroundColor: resolved.conversationMessage,
                  color: resolved.conversationText,
                }}
              >
                <span>Photos are in </span>
                <span
                  style={{
                    color: resolved.conversationLinkColor,
                    textDecoration: "underline",
                    textUnderlineOffset: "2px",
                  }}
                >
                  the folder
                </span>
                {showNumbers && (
                  <span
                    className="bcc-preview-callout"
                    style={{ top: "-0.45rem", right: "-0.45rem" }}
                  >
                    4
                  </span>
                )}
              </div>

              <div
                className="bcc-preview-bubble bcc-preview-bubble-own"
                style={{
                  backgroundColor: resolved.ownMessageFill,
                  color: resolved.ownMessageText,
                }}
              >
                <span>Got them, thanks</span>
                {showNumbers && (
                  <span
                    className="bcc-preview-callout"
                    style={{ top: "-0.45rem", left: "-0.45rem" }}
                  >
                    2
                  </span>
                )}
              </div>

              <div
                className="bcc-preview-bubble bcc-preview-bubble-received"
                style={{
                  backgroundColor: resolved.conversationMessage,
                  color: resolved.conversationText,
                }}
              >
                <span>See you at 2</span>
              </div>
            </div>

            <div
              className="bcc-preview-composer"
              style={{
                backgroundColor: resolved.conversationComposer,
                border: `1px solid ${resolved.conversationBorder}`,
              }}
            >
              <span style={{ color: resolved.conversationTextSubtle }}>Message</span>
              <span
                className="bcc-preview-send"
                style={{
                  backgroundColor: resolved.sendButtonFill,
                  color: resolved.sendButtonText,
                }}
              >
                ↑
              </span>
              {showNumbers && (
                <span
                  className="bcc-preview-callout"
                  style={{ top: "-0.45rem", right: "-0.45rem" }}
                >
                  3
                </span>
              )}
            </div>
          </div>
        </div>

        <p className="bcc-preview-caption">
          Text switches between black and white by itself, so it stays readable on any color.
        </p>
      </div>
    );
  };
}
