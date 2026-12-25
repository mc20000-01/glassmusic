/** User avatar with a generated fallback.
 */
import { useState } from "preact/hooks";
import { Container } from "flufi-ui/components";
import { addClass, addStyles } from "flufi-ui/common";
import type { User } from "../../common/net/types";

import "./style.css";

export type UserPfpProps = {
    size?: number,
    override?: string,
    class?: string
} & (
    { username: string } |
    { user: User }
);

export function UserPfp(props: UserPfpProps) {
    let username: string;
    if ("username" in props)
        username = props.username;
    else
        username = props.user.username;
    
    const [failed, setFailed] = useState(false);
    const [overlayFailed, setOverlayFailed] = useState(false);

    const sizeStyle = props.size != null && {
        "width": props.size,
        "height": props.size,
    };

    if (failed) {
        return (
            <Container
                class={addClass("pfp pfp-fallback", props.class)}
                other={{
                    style: addStyles(sizeStyle && {
                        ...sizeStyle,
                        "font-size": Math.max(12, Math.round((props.size ?? 40) * 0.42)),
                    }),
                    "aria-label": `${username} avatar`,
                    role: "img",
                }}
            >
                <span aria-hidden="true">{username.slice(0, 1).toUpperCase()}</span>
            </Container>
        );
    }

    return (
        <Container
            class={addClass("pfp", props.class)}
            other={{
                style: addStyles(sizeStyle),
            }}
        >
            {/* flufi's Image drops `alt`; native images keep the avatar named
                and the decorative overlay out of the a11y tree. */}
            <img
                class="pfp"
                src={`https://avatars.rotur.dev/${username}`}
                alt={`${username} avatar`}
                onError={() => setFailed(true)}
            />
            {!overlayFailed && (
                <img
                    class="overlay"
                    src={`https://avatars.rotur.dev/.overlay/${username}`}
                    alt=""
                    aria-hidden="true"
                    onError={() => setOverlayFailed(true)}
                />
            )}
        </Container>
    )
}