"""
Sohbette silme ve sabitleme: benden sil, geri al, sohbeti sil, mesaj ve sohbet sabitleme.
"""
from tests.conftest import API
from tests.test_api import me, wait_until_registered
from tests.test_paid_messages import new_guest, open_chat, say


def _setup(client):
    a, b = new_guest(client), new_guest(client)
    chat_id = open_chat(client, a, me(client, b)["id"])
    return a, b, chat_id


def _texts(client, headers, chat_id):
    return [m["text"] for m in client.get(f"{API}/conversations/{chat_id}", headers=headers).json()["messages"]]


def _row(client, headers, chat_id):
    return next((c for c in client.get(f"{API}/conversations", headers=headers).json() if c["id"] == chat_id), None)


def _send(client, headers, chat_id, text):
    response = client.post(f"{API}/conversations/{chat_id}/messages", headers=headers, json={"text": text})
    assert response.status_code == 201, response.text
    return response.json()["id"]


def _unread(client, headers):
    return client.get(f"{API}/conversations/unread-count", headers=headers).json()["unread_count"]


def test_delete_for_me_only_hides_my_copy(client):
    a, b, chat_id = _setup(client)
    _send(client, a, chat_id, "bir")
    second = _send(client, a, chat_id, "iki")
    assert client.delete(f"{API}/conversations/{chat_id}/messages/{second}", headers=b).status_code == 204
    assert _texts(client, b, chat_id) == ["bir"]
    assert _row(client, b, chat_id)["last_message"]["text"] == "bir"
    assert _texts(client, a, chat_id) == ["bir", "iki"]
    assert _row(client, a, chat_id)["last_message"]["text"] == "iki"


def test_unsend_removes_from_both_and_fixes_unread(client):
    a, b, chat_id = _setup(client)
    first = _send(client, a, chat_id, "bir")
    second = _send(client, a, chat_id, "iki")
    assert _unread(client, b) == 2
    url = f"{API}/conversations/{chat_id}/messages"
    # Başkasının mesajı geri alınamaz
    assert client.delete(f"{url}/{second}?scope=everyone", headers=b).json()["code"] == "not_your_message"

    with client.websocket_connect(f"/ws/me?token={b['Authorization'].removeprefix('Bearer ')}") as socket:
        wait_until_registered(socket)
        assert client.delete(f"{url}/{second}?scope=everyone", headers=a).status_code == 204
        event = socket.receive_json()
        assert event == {"event": "message:deleted", "payload": {"conversation_id": chat_id, "message_id": second}}
    assert _unread(client, b) == 1
    assert _row(client, b, chat_id)["last_message"]["text"] == "bir"
    assert _texts(client, b, chat_id) == _texts(client, a, chat_id) == ["bir"]
    assert client.delete(f"{url}/{second}?scope=everyone", headers=a).status_code == 404
    # Okunmuş mesajı geri almak sayacı eksiye düşürmez; sohbet boşalır
    assert client.delete(f"{url}/{first}?scope=everyone", headers=a).status_code == 204
    assert _unread(client, b) == 0
    assert _row(client, b, chat_id)["last_message"] is None


def test_clear_conversation_hides_until_new_message(client):
    a, b, chat_id = _setup(client)
    _send(client, a, chat_id, "eski")
    assert client.delete(f"{API}/conversations/{chat_id}", headers=b).status_code == 204
    assert _row(client, b, chat_id) is None and _unread(client, b) == 0
    # Okumadan sildi: gönderene "Görüldü" çıkmaz, sohbeti yerinde durur
    assert _row(client, a, chat_id)["last_message_seen"] is False
    assert _texts(client, a, chat_id) == ["eski"]
    _send(client, a, chat_id, "yeni")
    assert _unread(client, b) == 1
    assert _texts(client, b, chat_id) == ["yeni"]


def test_pin_messages_visible_to_both_with_limit(client):
    a, b, chat_id = _setup(client)
    ids = [_send(client, a, chat_id, f"m{i}") for i in range(4)]
    url = f"{API}/conversations/{chat_id}/messages"

    def pin(headers, message_id, pinned=True):
        return client.put(f"{url}/{message_id}/pin", headers=headers, json={"pinned": pinned})

    def pinned(headers):
        return [m["id"] for m in client.get(f"{API}/conversations/{chat_id}", headers=headers).json()["pinned_messages"]]

    assert [pin(a, i).status_code for i in ids[:3]] == [204] * 3
    assert pinned(b) == pinned(a) == ids[2::-1]
    assert pin(b, ids[3]).json()["code"] == "too_many_pins"
    assert pin(b, ids[0], False).status_code == 204          # karşı taraf da kaldırabilir
    client.delete(f"{url}/{ids[2]}?scope=everyone", headers=a)  # geri alınan sabitten de düşer
    assert pinned(a) == [ids[1]]


def test_pin_conversation_is_personal_and_first(client):
    a, b, chat_id = _setup(client)
    _send(client, a, chat_id, "ilk")
    newer = open_chat(client, a, me(client, new_guest(client))["id"])
    _send(client, a, newer, "sonraki")
    order = lambda h: [c["id"] for c in client.get(f"{API}/conversations", headers=h).json()]  # noqa: E731
    assert order(a) == [newer, chat_id]
    assert client.put(f"{API}/conversations/{chat_id}/pin", headers=a, json={"pinned": True}).status_code == 204
    assert order(a) == [chat_id, newer] and _row(client, a, chat_id)["is_pinned"]
    assert _row(client, b, chat_id)["is_pinned"] is False


def test_strangers_cannot_touch_messages(client):
    a, _, chat_id = _setup(client)
    message_id = say(client, a, chat_id).json()["id"]
    stranger = new_guest(client)
    base = f"{API}/conversations/{chat_id}"
    assert client.delete(base, headers=stranger).status_code == 404
    assert client.delete(f"{base}/messages/{message_id}", headers=stranger).status_code == 404
    assert client.put(f"{base}/messages/{message_id}/pin", headers=stranger, json={"pinned": True}).status_code == 404
    assert client.put(f"{base}/pin", headers=stranger, json={"pinned": True}).status_code == 404
