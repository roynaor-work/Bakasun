// Original offline bridge, CC0-1.0. No codec implementation is copied here.
// This bridge is deliberately restricted by decode-draco.py to one installed
// Debian libdraco build. Its private C++ layouts are NOT a portable public API.
// Native constructors/decoding come from that installed Apache-2.0 library.
#include <map>
#include <string>
#include <fstream>
#include <vector>
#include <iostream>
#include <cstring>
#include <stdexcept>
#include <cstdint>

namespace draco {
struct Status { int code; std::string error; };
struct Options { std::map<std::string, std::string> values; };
struct DecoderBuffer {
  alignas(16) unsigned char storage[128];
  DecoderBuffer();
  void Init(const char*, size_t);
};
struct Mesh { alignas(16) unsigned char storage[4096]; Mesh(); };
struct Decoder {
  Options global;
  std::map<int, Options> attribute;
  Status DecodeBufferToGeometry(DecoderBuffer*, Mesh*);
};
struct PointCloud { void* GetAttributeByUniqueId(unsigned) const; };
}

template<typename T> T field(const void* pointer, size_t offset) {
  T value; std::memcpy(&value, static_cast<const char*>(pointer) + offset, sizeof value);
  return value;
}

int main(int argc, char** argv) {
  try {
    if (argc < 4) throw std::runtime_error("usage: native-draco input.drc prefix attribute-id...");
    std::ifstream file(argv[1], std::ios::binary);
    if (!file) throw std::runtime_error("input unavailable");
    std::vector<char> bytes((std::istreambuf_iterator<char>(file)), {});
    draco::DecoderBuffer buffer;
    buffer.Init(bytes.data(), bytes.size());
    draco::Decoder decoder;
    // The short-lived process owns the native mesh until exit; the oversized
    // storage avoids pretending the private native Mesh layout is public.
    draco::Mesh mesh;
    auto status = decoder.DecodeBufferToGeometry(&buffer, &mesh);
    if (status.code) throw std::runtime_error(status.error);
    const unsigned points = field<unsigned>(&mesh, 0x100);
    const auto first = field<char*>(&mesh, 0x120), end = field<char*>(&mesh, 0x128);
    const auto indexBytes = end - first;
    if (!points || points > 10000000 || indexBytes <= 0 || indexBytes % 12)
      throw std::runtime_error("native mesh layout/count mismatch");
    std::ofstream indices(std::string(argv[2]) + ".indices", std::ios::binary);
    indices.write(first, indexBytes);
    std::cout << "{\"vertices\":" << points << ",\"indices\":" << indexBytes / 4 << ",\"attributes\":[";
    for (int j = 3; j < argc; j++) {
      const unsigned id = std::stoul(argv[j]);
      const auto attr = reinterpret_cast<draco::PointCloud*>(&mesh)->GetAttributeByUniqueId(id);
      if (!attr) throw std::runtime_error("missing native attribute");
      const auto components = field<unsigned char>(attr, 24);
      const auto type = field<unsigned>(attr, 28);
      const auto normalized = field<unsigned char>(attr, 32);
      const auto stride = field<size_t>(attr, 40), offset = field<size_t>(attr, 48);
      const auto data = field<void*>(attr, 0);
      const auto dataFirst = field<char*>(data, 0), dataEnd = field<char*>(data, 8);
      const auto mapping = field<unsigned*>(attr, 72);
      const auto identity = field<unsigned char>(attr, 100);
      const auto values = field<unsigned>(attr, 96);
      const size_t widths[] = {0,1,1,2,2,4,4,8,8,4,8,1};
      if (type > 11 || type == 0 || !components || components > 16 || !stride || stride > 1024)
        throw std::runtime_error("native attribute layout mismatch");
      const size_t elementBytes = widths[type] * components;
      std::ofstream out(std::string(argv[2]) + ".attr" + std::to_string(id), std::ios::binary);
      for (unsigned i = 0; i < points; i++) {
        const auto value = identity ? i : mapping[i];
        if (value >= values || offset + value * stride + elementBytes > size_t(dataEnd - dataFirst))
          throw std::runtime_error("native mapped attribute out of bounds");
        out.write(dataFirst + offset + value * stride, elementBytes);
      }
      if (j > 3) std::cout << ',';
      std::cout << "{\"id\":" << id << ",\"components\":" << unsigned(components)
        << ",\"dataType\":" << type << ",\"normalized\":" << unsigned(normalized) << '}';
    }
    std::cout << "]}\n";
    return 0;
  } catch (const std::exception& error) {
    std::cerr << error.what() << '\n'; return 1;
  }
}
